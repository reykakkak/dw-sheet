import OBR from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";

import { throwDice } from "./dice3d.js";

const NS = "com.example.dwsheet2";
// класс: [базовые ОЗ, кость урона, базовая нагрузка]
const CLASSES = { "Бард":[6,6,9], "Воин":[10,10,12], "Волшебник":[4,4,7], "Вор":[6,8,9],
  "Друид":[6,6,6], "Жрец":[8,6,10], "Паладин":[10,10,12], "Следопыт":[8,8,11] };
const STATS = [["str","Сила","СИЛ","Ослаблен"], ["dex","Ловкость","ЛОВ","Шатается"], ["con","Телосложение","ТЕЛ","Болен"],
  ["int","Интеллект","ИНТ","Оглушён"], ["wis","Мудрость","МДР","Ошеломлён"], ["cha","Харизма","ХАР","Изуродован"]];
// название, характеристика, условие
const BASE = [
  ["Руби и кромсай","str","Вы атакуете врага в ближнем бою."],
  ["Дать залп","dex","Вы целитесь и стреляете по врагу."],
  ["Спастись от угрозы","dex","Вы действуете, несмотря на опасность. Характеристика зависит от способа."],
  ["Встать на защиту","con","Вы защищаете кого-то или что-то."],
  ["Покопаться в памяти","int","Вы вспоминаете, что знаете о чём-то."],
  ["Изучить обстановку","wis","Вы внимательно осматриваетесь."],
  ["Договориться","cha","У вас есть рычаг влияния и вы чего-то просите."],
  ["Помочь или помешать","","Вы вмешиваетесь в чужое действие. Бросок + узы."],
  ["Последний вздох","","Вы при смерти."],
  ["Тяжкая ноша","","Вы действуете с перегрузом."],
  ["Разбить лагерь","","Вы останавливаетесь на отдых."],
  ["Нести дозор","wis","Что-то приближается во время вашего дозора."],
  ["Отправиться в опасное путешествие","wis","Вы идёте через враждебные земли."],
  ["Конец сессии","","Игровая встреча заканчивается."],
  ["Повысить уровень","","Есть время на отдых и достаточно опыта."],
  ["Пополнить припасы","cha","Вы закупаетесь в поселении."],
  ["Восстановить силы","","Вы отдыхаете в безопасности."],
  ["Пирушка","","Вы вернулись с добычей и устраиваете праздник."],
];
const baseMove = (b) => ({ b, name:BASE[b][0], stat:BASE[b][1], cond:BASE[b][2], bonus:0, s10:"", s7:"", s6:"", info:"" });
const statOpts = [["","без броска"], ...STATS.map(([k,,s]) => [k,s])];
// поля элементов списков: ключ, подпись, тип
const LISTS = {
  bonds: [["name","С кем"],["info","Узы","area"]],
  moves: [["name","Название хода"],["cond","Условие","area"],["stat","Бросок",statOpts],["bonus","Бонус","number"],
    ["s10","Успех (10+)","area"],["s7","Частичный успех (7–9)","area"],["s6","Провал (6-)","area"],["info","Подробности","area"]],
  gear: [["name","Название"],["props","Свойства"],["price","Цена","number"],["qty","Кол-во","number"],["weight","Вес","number"],
    ["type","","kind"],["on","Экипировано","checkbox"],["info","Подробности","area"]],
  spells: [["name","Название"],["level","Круг","number"],["on","Подготовлено","checkbox"],["info","Описание","area"]],
  mods: [["name","Название"],["bonus","Значение","number"],["on","Активен","checkbox"]],
};
const fresh = () => ({ name:"", cls:"Паладин", level:1, xp:0, hp:20, armorBonus:0, die:10, look:"", align:"", alignInfo:"",
  race:"", raceInfo:"", coin:0, hold:0, extra:0, mode:"norm", secret:false, str:10, dex:10, con:10, int:10, wis:10, cha:10,
  bonds:[], moves:BASE.map((_, i) => baseMove(i)), gear:[], spells:[], mods:[] });

// в комнате мало места: нетронутые базовые ходы храним одним номером
const pack = (s) => ({ ...s, moves: s.moves.map((m) => m.b != null && JSON.stringify(m) === JSON.stringify(baseMove(m.b)) ? { b:m.b } : m) });
const unpack = (s) => ({ ...fresh(), ...s, ...(s?.moves && { moves: s.moves.map((m) => m.name === undefined ? baseMove(m.b) : m) }) });

const $ = (q) => document.querySelector(q);
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
let saved = null;
try { saved = JSON.parse(localStorage.getItem(NS)); } catch {}
let mine = unpack(saved), s = mine, tab = "main", myId = "local", myName = "Игрок", online = false, timer, last = "Броски появятся здесь.";
const open = new Set();
let role = "вне Owlbear";
// кнопки типа предмета и поля, зависящие от типа
function kind(i) {
  const type = s.gear[i].type || "item";
  const num = (k, l) => `<label style="display:inline-block;margin-right:8px">${l} ${field(`gear.${i}.${k}`, "number", l)}</label>`;
  return `<div class="bar">${[["item","Предмет"],["weapon","Оружие"],["armor","Броня"]]
    .map(([v, l]) => `<button data-act="type" data-i="${i}.${v}" aria-pressed="${type === v}">${l}</button>`).join("")}</div>
    <div>${type === "weapon" ? num("damage", "Урон:") : type === "armor" ? num("armor", "Броня:") + num("plus", "+ Броня:") : ""}</div>`;
}
let others = {}; // листы других игроков из комнаты
const claimed = new Set();
const recipients = () => `<option value="">Кому…</option>` + Object.entries(others)
  .map(([k, v]) => `<option value="${esc(k.slice(NS.length + 1))}">${esc(v.name || "Без имени")} (${esc(v.owner)})</option>`).join("");
const giveForm = (i) => !online ? "" : `<label>Передать персонажу <select class="to">${recipients()}</select></label>
  <label>Сколько <input type="number" class="count" min="1" value="1"></label><button data-act="give" data-i="${i}">Передать</button> `;

async function give(button, i) {
  const box = button.closest("details"), to = box.querySelector(".to").value, item = mine.gear[i];
  if (!to) return say("Выберите, кому передать.");
  const n = Math.max(1, Math.min(Math.floor(box.querySelector(".count").value) || 1, item.qty ?? 1));
  button.disabled = true;
  try {
    await OBR.room.setMetadata({ [`${NS}.gift/${to}/${Date.now()}`]: { item: { ...item, qty: n, on: false }, from: mine.name || myName } });
  } catch {
    button.disabled = false;
    return say("Не удалось передать: в комнате мало места.");
  }
  const left = (item.qty ?? 1) - n;
  if (left > 0) item.qty = left;
  else mine.gear.splice(mine.gear.indexOf(item), 1);
  open.clear(); save(); say(`Передано: ${item.name || "предмет"} x${n}.`); render();
}
// забираем вещи, присланные мне (в том числе пока лист был закрыт)
function claim(meta) {
  for (const [k, v] of Object.entries(meta)) {
    if (!k.startsWith(`${NS}.gift/${myId}/`) || !v || claimed.has(k)) continue;
    claimed.add(k);
    mine.gear.push(v.item);
    save();
    OBR.room.setMetadata({ [k]: undefined });
    OBR.notification.show(`${v.from} передаёт вам: ${v.item.name || "предмет"} x${v.item.qty}`);
    render();
  }
}
let qty = 1, plus = 0, hist = [];
try { hist = JSON.parse(localStorage.getItem(NS + "log")) || []; } catch {}
const histText = () => hist.join("\n\n") || "Бросков пока нет.";
function remember(text) {
  hist.unshift(new Date().toLocaleTimeString("ru", { hour:"2-digit", minute:"2-digit" }) + "  " + text);
  hist.length = Math.min(hist.length, 50);
  localStorage.setItem(NS + "log", JSON.stringify(hist));
  if ($("#hist")) $("#hist").textContent = histText();
}
const dicePanel = () => `<div class="bar">Кубики: <input type="number" id="qty" min="1" max="20" value="${qty}" aria-label="Сколько кубиков">
  ${[4,6,8,10,12,20,100].map((n) => `<button data-dice="${n}">d${n}</button>`).join("")}
  ± <input type="number" id="plus" value="${plus}" aria-label="Модификатор к броску"></div>
  <details data-id="hist" ${open.has("hist") ? "open" : ""}><summary>История бросков</summary>
  <div id="hist" style="white-space:pre-line;max-height:180px;overflow:auto">${esc(histText())}</div><button data-clear>Очистить</button></details>`;

const mod = (v) => v <= 3 ? -3 : v <= 5 ? -2 : v <= 8 ? -1 : v <= 12 ? 0 : v <= 15 ? 1 : v <= 17 ? 2 : 3;
const total = (k) => mod(s[k]) - (s["d_" + k] ? 1 : 0);
const sign = (n) => (n >= 0 ? "+" : "") + n;
const die = (n) => 1 + Math.floor(Math.random() * n);

function field(path, type = "text", label = "") {
  const v = path.split(".").reduce((o, k) => o?.[k], s), a = `data-p="${path}" aria-label="${esc(label || path)}"`;
  if (Array.isArray(type)) return `<select ${a}>${type.map(([x, t]) => `<option value="${x}" ${String(v) === String(x) ? "selected" : ""}>${t}</option>`).join("")}</select>`;
  if (type === "area") return `<textarea ${a}>${esc(v)}</textarea>`;
  if (type === "checkbox") return `<input type="checkbox" ${a} ${v ? "checked" : ""}>`;
  return `<input type="${type}" ${a} value="${esc(v)}">`;
}
const block = (title, inner, right = "") => `<h2><span>${title}</span><span>${right}</span></h2>${inner}`;
const list = (key) => `<div class="list">${s[key].map((it, i) => {
  const id = `${key}.${i}`;
  return `<details data-id="${id}" ${open.has(id) ? "open" : ""}><summary>${key === "moves" ? `<button data-act="move" data-i="${i}" style="border:0;background:none;padding:0 2px;text-align:left">${esc(it.name) || "Без названия"}</button>` : esc(it.name) || "Без названия"}</summary>
    ${LISTS[key].map(([k, l, t]) => t === "kind" ? kind(i) : `<label>${l} ${field(`${id}.${k}`, t, l)}</label>`).join("")}
    ${key === "gear" ? giveForm(i) : ""}<button data-act="del" data-i="${id}">Удалить</button></details>`;
}).join("")}</div><button data-act="add" data-i="${key}">+ Добавить</button>`;

const pages = {
  main: () => `<div class="main"><div>
    <div class="stats">${STATS.map(([k, title, short, deb]) => `<div class="stat"><div class="top">${title} ${field(k, "number", title)}</div>
      <div class="low"><button class="circle" data-act="stat" data-i="${k}" aria-label="Бросок: ${title}">${short}<b id="m_${k}"></b></button>
      <label>${deb} -1 ${field("d_" + k, "checkbox", deb)}</label></div></div>`).join("")}</div>
    ${block("Ходы", list("moves"))}</div>
    <div>${block("Броня", "", `<span id="armorTotal"></span> · доп. ${field("armorBonus", "number", "Дополнительная броня")}`)}
      ${block("Очки здоровья", "", `${field("hp", "number")} / <span id="hpMax"></span>`)}
      ${block("Урон", "", '<span id="weapon"></span> ' + field("die", [4,6,8,10,12].map((n) => [n, "d" + n])) + ' <button data-act="dmg">Бросить</button>')}
      ${block("Внешность", field("look", "area"))}
      ${block("Мировоззрение", field("align") + field("alignInfo", "area"))}${block("Узы", list("bonds"))}
      ${block("Раса", field("race") + field("raceInfo", "area"))}${block("Глобальные модификаторы", list("mods"))}</div></div>`,
  extra: () => `<div class="main"><div>${block("Деньги", "", field("coin", "number"))}
    ${block("Снаряжение", list("gear"), 'Нагрузка <span id="load"></span>')}</div>
    <div>${block("Заклинания", list("spells"), 'Подготовлено: <span id="prep"></span>')}</div></div>`,
  conf: () => `<p>Версия листа 1.4. Ваша роль: <b>${role}</b></p><label>${field("secret", "checkbox")} Скрытые броски (вижу только я)</label>
    ${block("Discord", `<label>Ссылка вебхука <input type="password" id="hook" value="${esc(hook)}"></label><button data-test>Проверить</button>`)}
    ${block("Перенос персонажа", `<textarea id="json">${esc(JSON.stringify(pack(s)))}</textarea><button data-act="import">Загрузить из этого текста</button>`)}`,
};

function render() {
  $("#app").innerHTML = `<div class="head"><div class="logo">DW</div><div class="grow">
      <label>Имя ${field("name")}</label><label>Класс ${field("cls", Object.keys(CLASSES).map((c) => [c, c]))}</label></div>
      <div><label>Уровень ${field("level", "number")}</label><label>Опыт ${field("xp", "number")} / <span id="xpNeed"></span></label>
      <button data-act="up">Новый уровень</button></div></div>
    <div class="bar">${[["main","Главная"],["extra","Доп."],["conf","Настройки"]].map(([k, t]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${t}</button>`).join("")}
      <span class="grow"></span>${[["norm","Обычное"],["plus","Бонус +1"],["minus","Штраф -1"],["ask","Запрос"]].map(([k, t]) => `<button data-mode="${k}" aria-pressed="${s.mode === k}">${t}</button>`).join("")}
      ${s.mode === "ask" ? field("extra", "number", "Свой модификатор") : ""} Запас: ${field("hold", "number", "Запас")}</div>
    ${dicePanel()}<div id="log" aria-live="polite">${esc(last)}</div>${pages[tab]()}`;
  if (s !== mine) document.querySelectorAll("#app [data-p], #app [data-act], #app [data-mode]").forEach((e) => e.disabled = true);
  derived();
}
// броня: лучшая «Броня» из экипированных + все «+ Броня» + ручной бонус
const worn = (type) => s.gear.filter((g) => g.on && g.type === type);
const armorTotal = () => Math.max(0, ...worn("armor").map((g) => Number(g.armor) || 0))
  + worn("armor").reduce((n, g) => n + (Number(g.plus) || 0), 0) + Number(s.armorBonus || 0);
const weaponBonus = () => worn("weapon").reduce((n, g) => n + (Number(g.damage) || 0), 0);
function derived() {
  const [hp, , ld] = CLASSES[s.cls] || CLASSES["Паладин"];
  const set = (q, v) => { if ($(q)) $(q).textContent = v; };
  set("#armorTotal", armorTotal());
  set("#weapon", weaponBonus() ? sign(weaponBonus()) : "");
  set("#hpMax", hp + Number(s.con));
  set("#xpNeed", Number(s.level) + 7);
  set("#load", `${s.gear.reduce((n, g) => n + (g.weight || 0) * (g.qty ?? 1), 0)} / ${ld + mod(s.str)}`);
  set("#prep", s.spells.filter((x) => x.on).length);
  for (const [k] of STATS) set("#m_" + k, total(k));
}
function save() {
  localStorage.setItem(NS, JSON.stringify(mine));
  clearTimeout(timer);
  if (online) timer = setTimeout(() => OBR.room.setMetadata({ [`${NS}/${myId}`]: { ...pack(mine), owner: myName } })
    .catch(() => say("Не удалось сохранить в комнате: мало места (лимит 16 КБ). В браузере лист сохранён.")), 500);
}
// ссылка вебхука лежит отдельно от листа: не попадает ни в комнату, ни в экспорт
let hook = localStorage.getItem(NS + "hook") || "";
async function toDiscord(text) {
  if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(hook)) return false;
  try {
    const r = await fetch(hook, { method:"POST", headers:{ "Content-Type":"application/json" },
      body: JSON.stringify({ content: text.slice(0, 2000), allowed_mentions: { parse: [] } }) });
    return r.ok;
  } catch { return false; }
}
function say(text, share) {
  last = text;
  if (share) remember(text);
  if (share && hook && !mine.secret) toDiscord(text).then((ok) => { if (!ok && $("#log")) $("#log").textContent = text + "\nВ Discord не отправилось: проверьте ссылку в настройках."; });
  if ($("#log")) $("#log").textContent = text;
  if (share && online && !mine.secret) OBR.broadcast.sendMessage(NS + "/roll", text);
}
// в комнате кубики летят по всей карте, вне Owlbear — внутри листа
function fly(list) {
  if (!online) return throwDice(list);
  OBR.broadcast.sendMessage(NS + "/dice", list, { destination: mine.secret ? "LOCAL" : "ALL" });
  // если окно поверх карты не откликнулось, показываем кубики внутри листа
  const stop = OBR.broadcast.onMessage(NS + "/shown", () => { clearTimeout(wait); stop(); });
  const wait = setTimeout(() => {
    stop();
    throwDice(list);
    OBR.notification.show("Кубики по карте не работают: переустановите расширение.");
  }, 2000);
}
function roll(label, stat, bonus = 0, move) {
  const extra = { norm:0, plus:1, minus:-1, ask:Number(s.extra) }[s.mode];
  const m = (stat ? total(stat) : 0) + Number(bonus) + extra + s.mods.filter((x) => x.on).reduce((n, x) => n + Number(x.bonus || 0), 0);
  const a = die(6), b = die(6), sum = a + b + m;
  fly([[6, a], [6, b]]);
  const [res, key] = sum >= 10 ? ["успех", "s10"] : sum >= 7 ? ["частичный успех", "s7"] : ["провал, +1 опыт", "s6"];
  if (sum < 7) { s.xp++; save(); }
  say(`${s.name || myName}. ${label}: ${a} и ${b} ${sign(m)} = ${sum} (${res})${move?.[key] ? "\n" + move[key] : ""}`, true);
  render();
}

$("#app").addEventListener("input", (e) => {
  if (e.target.id === "qty") qty = Math.min(20, Math.max(1, Math.floor(e.target.value) || 1));
  if (e.target.id === "plus") plus = Math.floor(e.target.value) || 0;
  if (e.target.id === "hook") { hook = e.target.value.trim(); localStorage.setItem(NS + "hook", hook); }
  const p = e.target.dataset.p;
  if (!p) return;
  const path = p.split("."), k = path.pop(), o = path.reduce((x, y) => x[y], s), el = e.target;
  o[k] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value;
  if (p === "cls") { s.die = CLASSES[el.value][1]; render(); }
  if (k === "name" && path.length) {
    const head = el.closest("details").querySelector("summary");
    (head.querySelector("button") || head).textContent = el.value || "Без названия";
  }
  derived(); save();
});
$("#app").addEventListener("toggle", (e) => open[e.target.open ? "add" : "delete"](e.target.dataset.id), true);
$("#app").addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el) return;
  const { act, i, mode, dice } = el.dataset;
  if (dice) {
    const r = Array.from({ length: qty }, () => die(Number(dice)));
    fly(r.map((v) => [Number(dice), v]));
    say(`${mine.name || myName}. ${qty}d${dice}${plus ? " " + sign(plus) : ""}: ${r.join(" + ")}${plus ? " (" + sign(plus) + ")" : ""} = ${r.reduce((a, b) => a + b, plus)}`, true);
  }
  if ("test" in el.dataset) toDiscord(`${mine.name || myName}: лист подключён.`).then((ok) => say(ok ? "Отправлено в Discord." : "Не отправилось: проверьте ссылку вебхука."));
  if ("clear" in el.dataset) { hist = []; localStorage.removeItem(NS + "log"); $("#hist").textContent = histText(); }
  if (el.dataset.tab) { tab = el.dataset.tab; render(); return; }
  if (mode) { s.mode = mode; save(); render(); }
  if (act === "stat") roll(STATS.find((x) => x[0] === i)[1], i);
  if (act === "move") { const m = s.moves[i]; if (m.stat || m.bonus) roll(m.name, m.stat, m.bonus, m); else say(`${s.name || myName}: ${m.name}. ${m.cond}`, true); }
  if (act === "dmg") {
    const v = die(Number(s.die)), add = weaponBonus();
    fly([[Number(s.die), v]]);
    say(`${s.name || myName}. Урон d${s.die}${add ? " " + sign(add) : ""}: ${add ? `${v} (${sign(add)}) = ${v + add}` : v}`, true);
  }
  if (act === "add") { open.add(`${i}.${s[i].length}`); s[i].push(i === "moves" ? { ...baseMove(0), b:null, name:"Новый ход", stat:"", cond:"" } : { name:"" }); save(); render(); }
  if (act === "give") give(el, i);
  if (act === "type") { const [n, v] = i.split("."); s.gear[n].type = v; save(); render(); }
  if (act === "del") { const [k, n] = i.split("."); s[k].splice(n, 1); open.clear(); save(); render(); }
  if (act === "up") {
    const need = Number(s.level) + 7;
    if (s.xp < need) say(`Для нового уровня нужно ${need} опыта.`);
    else { s.xp -= need; s.level++; save(); render(); }
  }
  if (act === "import") {
    try { mine = s = unpack(JSON.parse($("#json").value)); save(); render(); say("Персонаж загружен."); }
    catch { say("Это не похоже на сохранённый лист: вставьте текст целиком."); }
  }
});
render();

// растягивание окна за правый нижний угол, размер запоминается
function resizable() {
  const clamp = (v, min, max) => Math.round(Math.min(max, Math.max(min, v)));
  const grip = document.body.appendChild(Object.assign(document.createElement("div"), { id:"grip", title:"Потяните, чтобы изменить размер" }));
  let size = { w:900, h:700 }, start;
  try { size = JSON.parse(localStorage.getItem(NS + "size")) || size; } catch {}
  const apply = () => Promise.all([OBR.action.setWidth(size.w), OBR.action.setHeight(size.h)]);
  apply();
  grip.onpointerdown = (e) => { grip.setPointerCapture(e.pointerId); start = { x:e.screenX, y:e.screenY, ...size }; };
  grip.onpointermove = (e) => {
    if (!start) return;
    size = { w: clamp(start.w + e.screenX - start.x, 360, 1800), h: clamp(start.h + e.screenY - start.y, 400, 1200) };
    apply();
  };
  grip.onpointerup = grip.onpointercancel = () => { start = null; localStorage.setItem(NS + "size", JSON.stringify(size)); };
}

if (OBR.isAvailable) OBR.onReady(async () => {
  online = true;
  resizable();
  myId = OBR.player.id;
  myName = await OBR.player.getName();
  const meta = await OBR.room.getMetadata();
  if (!saved && meta[`${NS}/${myId}`]) { mine = s = unpack(meta[`${NS}/${myId}`]); render(); }
  let isGM = (await OBR.player.getRole()) === "GM";
  // чужие листы открывает только мастер; игрокам нужны лишь имена для передачи вещей
  const refresh = (m) => {
    role = isGM ? "Мастер" : "Игрок";
    others = Object.fromEntries(Object.entries(m).filter(([k, v]) => k.startsWith(NS + "/") && k !== `${NS}/${myId}` && v));
    const sel = $("#who"), old = sel.value;
    sel.replaceChildren(new Option("Мой лист", ""), ...(isGM ? Object.entries(others).map(([k, v]) => new Option(`${v.name || "Без имени"} (${v.owner})`, k)) : []));
    sel.value = isGM && others[old] ? old : "";
    $("#gm").hidden = !isGM;
    if (old) { s = sel.value ? unpack(others[sel.value]) : mine; render(); }
    claim(m);
    for (const el of document.querySelectorAll("select.to")) {
      const chosen = el.value;
      el.innerHTML = recipients();
      el.value = chosen;
      if (el.selectedIndex < 0) el.value = "";
    }
  };
  refresh(meta);
  render();
  OBR.room.onMetadataChange(refresh);
  OBR.player.onChange(async (p) => {
    if ((p.role === "GM") === isGM) return;
    isGM = p.role === "GM";
    refresh(await OBR.room.getMetadata());
  });
  $("#who").onchange = () => { const k = $("#who").value; s = k && isGM ? unpack(others[k]) : mine; open.clear(); render(); };
  OBR.broadcast.onMessage(NS + "/roll", (e) => { say(e.data); remember(e.data); OBR.notification.show(e.data); });
  save();
});
