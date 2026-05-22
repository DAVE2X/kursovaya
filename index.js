//игрок
const player = {
    name: "",
    health: 100,
    maxHealth: 100,
    strength: 10,
    level: 1,
    experience: 0,
    inventory: [],
    location: "home",
    history: []
};

//локации
const directionAliases = {
    улица: "street",
    street: "street",
    дом: "home",
    home: "home",
    проспит: "prospit",
    prospit: "prospit",
    пузырь: "dreambubble",
    "пузырь сна": "dreambubble",
    "пузырь": "dreambubble",
    север: "street",
    юг: "home",
    восток: "prospit",
    запад: "dreambubble"
};

let items = {};
let locations = {};
let npcs = {};
let battleTemplates = {};

let currentEnemy = null;
let isBattleActive = false;
let isGameOver = false;
let defeatedEnemies = new Set();
let dialogueState = null; // 
let is612Active = false;
let is413Active = false;

// загрузка данных игры из JSON файлов
async function loadGameData() {
    const [itemsResponse, locationsResponse, npcsResponse, battleTemplatesResponse] = await Promise.all([
        fetch("./items.json"),
        fetch("./locations.json"),
        fetch("./npc.json"),
        fetch("./battles.json")
    ]);
    if (!itemsResponse.ok || !locationsResponse.ok || !npcsResponse.ok || !battleTemplatesResponse.ok) {
        throw new Error("Не удалось загрузить файлы данных игры.");
    }
    items = await itemsResponse.json();
    locations = await locationsResponse.json();
    npcs = await npcsResponse.json();
    battleTemplates = await battleTemplatesResponse.json();
}

//инициализация игры и привязка обработчиков
async function init() {
    try {
        await loadGameData();
    } catch (error) {
        console.error(error);
        log("Не удалось загрузить данные игры. Обновите страницу.", "warning");
        return;
    }
    document.getElementById("startForm").addEventListener("submit", startGame);
    document.getElementById("sendCommand").addEventListener("click", sendCommand);
    document.getElementById("commandInput").addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            sendCommand();
        }
    });
    document.getElementById("saveGame").addEventListener("click", saveGame);
    document.getElementById("loadGame").addEventListener("click", loadGame);
    document.getElementById("loadButton").addEventListener("click", loadGame);
    document.getElementById("helpButton").addEventListener("click", showHelp);
    updateSaveHint();
}

//запуск НОВОЙ игры
function startGame(event) {
    event.preventDefault();
    const nameInput = document.getElementById("name");
    const locationInput = document.getElementById("startLocation");
    if (!nameInput || !locationInput) {
        log("Ошибка: не найдены элементы формы старта игры.", "warning");
        return;
    }
    const name = nameInput.value.trim();
    const selectedLocation = locationInput.value || "home";
    if (!name) {
        log("Введите имя персонажа.", "warning");
        nameInput.focus();
        return;
    }
    if (!locations[selectedLocation]) {
        log(`Ошибка: локация ${selectedLocation} не найдена.`, "warning");
        return;
    }
    player.name = name;
    player.location = selectedLocation;
    player.health = player.maxHealth;
    player.experience = 0;
    player.level = 1;
    player.inventory = [];
    player.history = [];
    currentEnemy = null;
    isBattleActive = false;
    isGameOver = false;
    defeatedEnemies = new Set();
    dialogueState = null;
    document.querySelector(".start-screen").classList.add("hidden");
    document.querySelector(".game").classList.remove("hidden");
    document.getElementById("playerName").textContent = `${player.name}`;
    log(`Игра началась. Вы вошли в локацию: ${locations[player.location].name}.`, "info");
    renderGame();
}

//конец игры
function finishGame() {
    if (!locations['ending']) {
        log('Все квесты выполнены, но место окончания не настроено.', 'warning');
        return;
    }
    player.location = 'ending';
    player.history.push('Все квесты выполнены. Вы попали в новую локацию.');
    log('Все квесты выполнены. Вы были перенесены в последнее место и игра окончена.', 'info');
    isGameOver = true;
    isBattleActive = false;
    disableGameButtons();
    renderGame();
}

//сохранение игры
function saveGame() {
    const saveData = {
        player,
        locations,
        npcs,
        currentEnemy,
        isBattleActive,
        isGameOver,
        defeatedEnemies: Array.from(defeatedEnemies)
    };
    localStorage.setItem("textAdventureSave", JSON.stringify(saveData));
    log("Игра сохранена.");
    updateSaveHint();
}

//загрузка игры
function loadGame() {
    const saved = localStorage.getItem("textAdventureSave");
    if (!saved) {
        log("Сохранений не найдено.", "warning");
        return;
    }
    try {
        const data = JSON.parse(saved);
        Object.assign(player, data.player);
        Object.keys(locations).forEach(key => {
            if (data.locations && data.locations[key]) {
                locations[key].items = data.locations[key].items;
            }
        });
        Object.keys(npcs).forEach(key => {
            if (data.npcs && data.npcs[key]) {
                npcs[key].questCompleted = data.npcs[key].questCompleted;
                npcs[key].questAccepted = data.npcs[key].questAccepted;
                npcs[key].talked = data.npcs[key].talked || false;
            }
        });
        currentEnemy = data.currentEnemy;
        isBattleActive = data.isBattleActive;
        isGameOver = data.isGameOver || false;
        defeatedEnemies = new Set(data.defeatedEnemies || []);
        document.querySelector(".start-screen").classList.add("hidden");
        document.querySelector(".game").classList.remove("hidden");
        document.getElementById("playerName").textContent = player.name;
        log("Сохранение загружено.");
        renderGame();
        if (isGameOver || player.health <= 0) {
            disableGameButtons();
        } else {
            enableGameButtons();
        }
    } catch (error) {
        log("Не удалось загрузить сохранение.", "warning");
        console.error(error);
    }
}

//рендер UI игры
function renderGame() {
    const hadGreyCaps = document.body.classList.contains("grey-caps");
    document.body.className = player.location;
    if (hadGreyCaps) {
        document.body.classList.add("grey-caps");
    }
    renderStatus();
    renderLocation();
    renderHistory();
}

//обновление панели состояния игрока
function renderStatus() {
    document.getElementById("playerName").textContent = `Игрок: ${player.name}`;
    document.getElementById("healthStatus").textContent = `Здоровье: ${player.health}/${player.maxHealth}`;
    document.getElementById("levelStatus").textContent = `Уровень: ${player.level}`;
    document.getElementById("xpStatus").textContent = `Опыт: ${player.experience}`;
    document.getElementById("inventoryStatus").textContent = `Инвентарь: ${player.inventory.length ? player.inventory.map(id => `${items[id].name} (${items[id].description})`).join(", ") : "пусто"}`;
}

//информация о текущей локации
function renderLocation() {
    const location = locations[player.location];
    if (!location) {
        log("Ошибка: текущая локация не найдена.", "warning");
        return;
    }
    document.getElementById("locationName").textContent = location.name;
    document.getElementById("locationDescription").textContent = location.description;
    document.getElementById("locationExits").textContent = `Выходы: ${location.exits.map(exitId => locations[exitId].name).join(", ")}`;
    document.getElementById("locationItems").textContent = `Предметы: ${location.items.length ? location.items.map(id => items[id].name).join(", ") : "нет предметов"}`;
    const npcsHere = Object.values(npcs).filter(npc => npc.location === player.location);
    document.getElementById("locationNpcs").textContent = `Персонажи: ${npcsHere.length ? npcsHere.map(npc => npc.name).join(", ") : "никого нет"}`;
}

//история действий
function renderHistory() {
    const historyList = document.getElementById("historyList");
    historyList.innerHTML = "";
    player.history.slice(-10).forEach(entry => {
        const li = document.createElement("li");
        li.textContent = entry;
        historyList.appendChild(li);
    });
}

//отключает ввод кнопок
function disableGameButtons() {
    const input = document.getElementById("commandInput");
    const sendBtn = document.getElementById("sendCommand");
    if (input) input.disabled = true;
    if (sendBtn) sendBtn.disabled = true;
}

//включает ввод кнопок
function enableGameButtons() {
    const input = document.getElementById("commandInput");
    const sendBtn = document.getElementById("sendCommand");
    if (input) input.disabled = false;
    if (sendBtn) sendBtn.disabled = false;
}

//вывод текста в область сюжета
function log(message, type = "normal") {
    const output = document.getElementById("output");
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    paragraph.className = `output-${type}`;
    output.appendChild(paragraph);
    output.scrollTop = output.scrollHeight;
}

//чтение отправленой команды и ее обработка
function sendCommand() {
    const input = document.getElementById("commandInput");
    const command = input.value.trim();
    if (!command) {
        return;
    }
    if (command.toLowerCase() === "612") {
        if (is612Active) {
            log("Режим 612 уже активирован.", "warning");
        } else {
            is612Active = true;
            activateGreyMode();
        }
        input.value = "";
        return;
    }
    if (isGameOver || player.health <= 0) {
        log("Вы мертвы и не можете выполнять команды.", "error");
        input.value = "";
        return;
    }
    log(`> ${command}`, "command");
    processCommand(command.toLowerCase());
    input.value = "";
}

//разбор и выполнение команд игрока
function processCommand(command) {
    if (command === "413") {
        if (is413Active) {
            log("Режим 413 уже активирован.", "warning");
            return;
        }
        is413Active = true;
        giveSecretWeapons();
        prepareDadFight();
        return;
    }
    if (dialogueState) {
        const choiceIndex = parseInt(command, 10);
        let chosen = null;
        if (!isNaN(choiceIndex) && choiceIndex >= 1 && choiceIndex <= dialogueState.options.length) {
            chosen = dialogueState.options[choiceIndex - 1];
        } else {
            chosen = dialogueState.options.find(o => o.label.toLowerCase() === command);
        }
        if (!chosen) {
            if (command === 'отмена' || command === 'cancel') {
                log('Диалог отменён.');
                dialogueState = null;
                return;
            }
            log('Пожалуйста, выберите вариант ответом номером или напишите точный текст варианта.', 'warning');
            return;
        }
        player.history.push(`Сказал ${dialogueState.npc.name}: ${chosen.label}`);
        log(`Вы: ${chosen.label}`);
        if (chosen.reply) {
            log(`${dialogueState.npc.name}: ${chosen.reply}`);
        }
        if (chosen.effect) {
                if (chosen.effect.type === 'xp') {
                player.experience += chosen.effect.value;
                log(`Вы получили ${chosen.effect.value} опыта.`);
            }
            if (chosen.effect.type === 'friendliness') {
                dialogueState.npc.isFrienly = chosen.effect.value > 0;
            }
            if (chosen.effect.type === 'item') {
                const itemId = chosen.effect.value;
                if (items[itemId]) {
                    player.inventory.push(itemId);
                    log(`Вы получили предмет: ${items[itemId].name}.`);
                } else {
                    log(`Предмет ${itemId} не найден.`, 'warning');
                }
            }
            if (chosen.effect.type === 'acceptQuest') {

    dialogueState.npc.questAccepted = true;
    dialogueState.npc.talked = true;

    log(`Квест принят: ${dialogueState.npc.quest.description}`);

    // сразу продолжаем обычный диалог
    if (dialogueState.npc.dialogues?.length) {

        const randomDialogue =
            dialogueState.npc.dialogues[
                Math.floor(Math.random() * dialogueState.npc.dialogues.length)
            ];

        log(`${dialogueState.npc.name}: ${randomDialogue}`);

        if (dialogueState.npc.options?.length) {

            renderDialogueTextOptions(
                dialogueState.npc,
                dialogueState.npc.options
            );

            return;
        }
    }
}
        }
        dialogueState = null;
        checkLevelUp();
        renderStatus();
        return;
    }
    if (command === "помощь" || command === "help") {
        showHelp();
        return;
    }
    if (command === "осмотреться" || command === "смотреть" || command === "осмотр") {
        renderLocation();
        log("Вы внимательно осмотрелись вокруг.");
        return;
    }
    if (command.startsWith("идти ") || command.startsWith("пойти ") || command.startsWith("move ")) {
        const target = command.replace(/^(идти|пойти|move)\s+/, "").trim();
        moveTo(target);
        return;
    }
    if (command.startsWith("взять ") || command.startsWith("take ")) {
        const target = command.replace(/^(взять|take)\s+/, "").trim();
        takeItem(target);
        return;
    }
    if (command.includes("инвентарь") || command === "inventory") {
        showInventory();
        return;
    }
    if (command.startsWith("поговорить") || command.startsWith("talk") || command.startsWith("пообщаться")) {
        const target = command.replace(/^(поговорить|talk|пообщаться)\s*(с\s*)?/, "").trim();
        talkToNpc(target);
        return;
    }
    if (command.startsWith("использовать ") || command.startsWith("use ")) {
        const target = command.replace(/^(использовать|use)\s+/, "").trim();
        useItem(target);
        return;
    }
    if (command.includes("сохранить") || command === "save") {
        saveGame();
        return;
    }
    if (command.includes("загрузить") || command === "load") {
        loadGame();
        return;
    }
    if (command.includes("атака") || command.includes("удар") || command.includes("бой") || command === "attack") {
        attackCurrentEnemy();
        return;
    }
    if (command.startsWith("осмотреть ") || command.startsWith("examine ")) {
        const target = command.replace(/^(осмотреть|examine)\s+/, "").trim();
        examineItem(target);
        return;
    }
    log("Команда не распознана. Нажмите 'Помощь' для списка команд.", "warning");
}

//передвижение по локациям
function moveTo(target) {
    //если в бою
    if (isBattleActive) {
        log("Вы в бою и не можете покинуть местоположение.", "warning");
        return;
    }
    //если выбор введенной локации недоступен
    const alias = directionAliases[target] || target;
    const location = locations[player.location];
    if (!location.exits.includes(alias)) {
        log(`Вы не можете пойти туда: ${target}.`, "warning");
        return;
    }
    player.location = alias;
    player.history.push(`Перешел в локацию ${locations[alias].name}`);
    log(`Вы переместились в ${locations[alias].name}.`);
    currentEnemy = getLocationEnemy(alias);
    if (currentEnemy) {
        beginBattle(currentEnemy);
    }
    renderGame();
}

//поднятие предметов
function takeItem(target) {
    const location = locations[player.location];
    const foundItem = Object.values(items).find(item => item.name.toLowerCase() === target || item.id === target);
    if (!foundItem || !location.items.includes(foundItem.id)) {
        log(`Здесь нет предмета «${target}».`, "warning");
        return;
    }
    location.items = location.items.filter(id => id !== foundItem.id);
    player.inventory.push(foundItem.id);
    player.history.push(`Взял предмет ${foundItem.name}`);
    log(`Вы взяли ${foundItem.name}.`);
    renderGame();
}

//использование предмета
function useItem(target) {
    if (!target) {
        log("Укажите, что использовать.", "warning");
        return;
    }
    const inventoryItem = player.inventory.find(id => items[id].name.toLowerCase() === target || id === target);
    if (!inventoryItem) {
        log(`В инвентаре нет предмета «${target}».`, "warning");
        return;
    }
    const item = items[inventoryItem];
    if (item.effect === "heal") {
        player.health = Math.min(player.maxHealth, player.health + item.value);
        player.inventory = player.inventory.filter(id => id !== inventoryItem);
        player.history.push(`Использовал ${item.name}`);
        log(`Вы использовали ${item.name} и восстановили ${item.value} здоровья.`);
        renderGame();
        return;
    }
    if (item.effect === "strength") {
        player.strength += item.value;
        player.inventory = player.inventory.filter(id => id !== inventoryItem);
        player.history.push(`Использовал ${item.name}`);
        log(`Вы использовали ${item.name} и повысили силу на ${item.value}.`);
        renderGame();
        return;
    }
    if (item.effect === "skill") {
        player.experience += 20;
        player.inventory = player.inventory.filter(id => id !== inventoryItem);
        player.history.push(`Прочитал ${item.name}`);
        log(`Вы прочитали ${item.name} и получили опыт.`);
        checkLevelUp();
        renderGame();
        return;
    }
    log(`Нельзя использовать ${item.name}.`);
}

//показ содержимого инвентаря
function showInventory() {
    if (!player.inventory.length) {
        log("Инвентарь пуст.");
        return;
    }
    const counts = player.inventory.reduce((acc, id) => {
        acc[id] = (acc[id] || 0) + 1;
        return acc;
    }, {});
    log("Инвентарь:");
    Object.entries(counts).forEach(([id, qty]) => {
        const item = items[id];
        if (item) {
            const label = `${item.name}${qty > 1 ? ` ×${qty}` : ""}`;
            log(`• ${label}: ${item.description}`);
        }
    });
}

//поговорить с нпс
function talkToNpc(target) {
    if (!target) {
        log("С кем вы хотите поговорить? Укажите имя персонажа.", "warning");
        return;
    }
    const npc = Object.values(npcs).find(
        n => n.location === player.location &&
        n.name.toLowerCase() === target
    );
    if (!npc) {
        log(`Здесь нет персонажа с именем «${target}».`, "warning");
        return;
    }
    const canFinish = canCompleteQuest(npc);
    if (npc.quest && npc.questAccepted && canFinish) {
        completeNpcQuest(npc);
        return;
    }
    if (npc.quest && !npc.questAccepted && !npc.questCompleted) {
        log(`${npc.name}: ${npc.quest.offerText}`);
        const questOptions = [
            {
                label: "Да, я помогу.",
                reply: npc.quest.acceptReply || "Спасибо.",
                effect: { type: "acceptQuest" }
            },
            {
                label: "Нет, позже.",
                reply: npc.quest.declineReply || "Ладно.",
                effect: null
            }
        ];
        renderDialogueTextOptions(npc, questOptions);
        return;
    }
    npc.talked = true;
    const dialogue =
        npc.dialogues[
            Math.floor(Math.random() * npc.dialogues.length)
        ];
    log(`${npc.name}: ${dialogue}`);
    if (npc.options && npc.options.length > 0) {
        renderDialogueTextOptions(npc, npc.options);
    }
}
function renderDialogueTextOptions(npc, options) {
    const output = document.getElementById('output');
    const intro = document.createElement('p');
    intro.textContent = 'Возможные ответы (введите номер варианта или точный текст):';
    output.appendChild(intro);
    options.forEach((opt, idx) => {
        const p = document.createElement('p');
        p.textContent = `${idx + 1}) ${opt.label}`;
        p.className = 'dialogue-option-text';
        output.appendChild(p);
    });
    output.scrollTop = output.scrollHeight;
    dialogueState = { npc, options };
    enableGameButtons();
}

//проверка условий завершения квеста
function canCompleteQuest(npc) {
    if (!npc.quest || !npc.questAccepted || npc.questCompleted) {
        return false;
    }
    if (npc.quest.itemRequired) {
        return player.inventory.includes(npc.quest.itemRequired);
    }
    if (npc.quest.enemyRequired) {
        return defeatedEnemies.has(npc.quest.enemyRequired);
    }
    return false;
}

//завершение квеста
function completeNpcQuest(npc) {
    if (!npc.quest) {
        return;
    }
    if (npc.quest.itemRequired) {
        player.inventory = player.inventory.filter(id => id !== npc.quest.itemRequired);
    }
    npc.questCompleted = true;
    npc.questAccepted = false;
    log(`${npc.name}: ${npc.quest.completeReply || 'Задание выполнено.'}`);
    if (npc.quest.reward) {
        const reward = npc.quest.reward;
        if (reward.xp) {
            player.experience += reward.xp;
            log(`Вы получили ${reward.xp} опыта.`);
        }
        if (reward.item && items[reward.item]) {
            player.inventory.push(reward.item);
            log(`Вы получили предмет: ${items[reward.item].name}.`);
        }
    }
    checkLevelUp();
    renderGame();
    if (areAllQuestsComplete()) {
        finishGame();
    }
}

//проверка завершены ли квесты
function areAllQuestsComplete() {
    return Object.values(npcs).filter(npc => npc.quest).every(npc => npc.questCompleted);
}

//секретное оружие при вводе 413
function giveSecretWeapons() {
    const secretItems = ["zellihto"];
    let given = [];
    secretItems.forEach(id => {
        if (items[id]) {
            player.inventory.push(id);
            given.push(items[id].name);
        }
    });
    if (given.length) {
        log(`Вы получили секретное мощное оружие: ${given.join(", ")}.`);
    } else {
        log("Секретное оружие не найдено в данных игры.", "warning");
    }
}

//подготовка босса при вводе 413
function prepareDadFight() {
    if (isBattleActive) {
        log("Вы уже в бою.");
        return;
    }
    if (!battleTemplates.dadBoss) {
        log("Враг папа пока не настроен.", "warning");
        return;
    }
    const currentLocation = player.location;
    currentEnemy = JSON.parse(
        JSON.stringify(battleTemplates.dadBoss)
    );
    beginBattle(currentEnemy);
    document.body.className = currentLocation;
    if (is612Active) {
        document.body.classList.add("grey-caps");
    }
}
    function activateGreyMode() {
    document.body.classList.add("grey-caps");
    log("РЕЖИМ КАРКАТА АКТИВИРОВАН.");
}

//получает врага для какой-либо локации
function getLocationEnemy(locationId) {
    const cloneIfAlive = (template) => {
        if (!template) return null;
        const id = template.id;
        if (defeatedEnemies.has(id)) return null;
        return JSON.parse(JSON.stringify(template));
    };

    if (locationId === "prospit") {
        return cloneIfAlive(battleTemplates.jackNoir);
    }
    if (locationId === "street") {
        return cloneIfAlive(battleTemplates.broStrider);
    }
    if (locationId === "dreambubble") {
        const opts = [battleTemplates.condescension, battleTemplates.lordEnglish];
        const shuffled = opts.sort(() => Math.random() - 0.5);
        for (const t of shuffled) {
            const candidate = cloneIfAlive(t);
            if (candidate) return candidate;
        }
        return null;
    }
    return null;
}

//начало битвы
function beginBattle(enemy) {
    currentEnemy = enemy;
    isBattleActive = true;
    log(`Вам встречается ${enemy.name}! Начинается бой.`);
    renderLocation();
}

//атака врага
function attackCurrentEnemy() {
    //если игрок умер
    if (isGameOver) {
        log("Игра окончена. Невозможно выполнить действие.", "error");
        return;
    }

    if (!isBattleActive || !currentEnemy) {
        log("Нет врага для атаки.", "warning");
        return;
    }

    if (defeatedEnemies.has(currentEnemy.id)) {
        log(`Вы уже побеждали ${currentEnemy.name}. Этот враг не может появиться снова.`, "warning");
        return;
    }

    const playerDamage = getAttackDamage(player.strength);
    currentEnemy.health -= playerDamage;
    log(`Вы нанесли ${playerDamage} урона ${currentEnemy.name}.`);
    if (currentEnemy.health <= 0) {
        defeatedEnemies.add(currentEnemy.id);
        winBattle();
        return;
    }
    const enemyDamage = getAttackDamage(currentEnemy.strength);
    player.health -= enemyDamage;
    log(`${currentEnemy.name} нанес вам ${enemyDamage} урона.`);
    if (player.health <= 0) {
        player.health = 0;
        isGameOver = true;
        isBattleActive = false;
        log("Вы погибли в бою. Игра окончена.", "warning");
        renderStatus();
        disableGameButtons();
        renderLocation();
        return;
    }
    renderStatus();
}

//случайный урон + крит
function getAttackDamage(strength) {
    const base = strength + Math.floor(Math.random() * 5);
    const crit = Math.random() < 0.2;
    return crit ? base * 2 : base;
}

//победа в битве
function winBattle() {
    log(`Вы победили ${currentEnemy.name}!`);
    player.experience += currentEnemy.rewardXp;
    player.history.push(`Победил ${currentEnemy.name}`);
    currentEnemy.loot.forEach(itemId => player.inventory.push(itemId));
    log(`Вы получили ${currentEnemy.rewardXp} опыта и предмет ${items[currentEnemy.loot[0]].name}.`);
    isBattleActive = false;
    currentEnemy = null;
    checkLevelUp();
    renderGame();
}

//увеличение уровня
function checkLevelUp() {
    const nextLevelXp = player.level * 50;
    if (player.experience >= nextLevelXp) {
        player.level += 1;
        player.maxHealth += 20;
        player.health = player.maxHealth;
        player.strength += 2;
        player.experience -= nextLevelXp;
        player.history.push(`Повысил уровень до ${player.level}`);
        log(`Поздравляем! Вы достигли уровня ${player.level}.`);
    }
}

//кнопка "помощь"
function showHelp() {
    log("Доступные команды: идти <место>, взять <предмет>, поговорить <имя>, использовать <предмет>, бой/удар/атака/attack - команды во время боя, инвентарь, сохранить, загрузить, помощь.");
}

//обновление подсказок
function updateSaveHint() {
    const hint = document.getElementById("saveHint");
    hint.textContent = localStorage.getItem("textAdventureSave") ? "Сохранение доступно для загрузки." : "Сохранений пока нет.";
}

window.addEventListener("DOMContentLoaded", init);
