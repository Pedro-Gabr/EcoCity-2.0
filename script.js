'use strict';

/* =========================================================
   EcoCity 2.0 — Simulador de Sustentabilidade
   ---------------------------------------------------------
   Estrutura:
   1. Configuração e dados (construções, eventos, missões)
   2. Utilitários
   3. Classe Game: simulação, ações do jogador e interface
   ========================================================= */

/* ---------- 1. Configuração ---------- */

const CONFIG = {
    maxDays: 100,
    cols: 12,
    rows: 9,
    startMoney: 10000,
    startPopulation: 100,
    startHappiness: 60,
    startPollution: 10,
    speeds: { 1: 3000, 2: 1500, 3: 700 },    // ms por dia
    maxLevel: 3,
    workforceRatio: 0.6,                     // fração dos moradores que trabalha
    incomePerResident: 1.2,                  // $/dia por morador
    incomePerWorker: 2.5,                    // $/dia extra por trabalhador empregado
    minPopulation: 20,                       // abaixo disso a cidade vira "fantasma"
    severeShortage: 0.2,                     // falta de energia (fração) que conta para o apagão total
    demolishRefund: 0.4,
    maxMigrantQueue: 400,
    campaign: { cost: 1000, cooldown: 7, duration: 5, happiness: 10, awareness: 5, maxAwareness: 25 },
    taxes: {
        low:    { mult: 0.7, happiness: 8,   hint: 'Arrecadação −30%, mas os moradores ficam mais felizes (+8).' },
        normal: { mult: 1.0, happiness: 0,   hint: 'Arrecadação padrão, sem efeito na felicidade.' },
        high:   { mult: 1.4, happiness: -12, hint: 'Arrecadação +40%, mas a felicidade cai (−12).' }
    },
    // Limites que levam à derrota se mantidos por "graceDays" dias seguidos
    limits: { pollution: 90, happiness: 10 },
    graceDays: { pollution: 3, happiness: 3, blackout: 5, debt: 7 },
    saveKey: 'ecocity2-save-v1',
    bestKey: 'ecocity2-best-v1'
};

const BUILDINGS = {
    house: {
        name: 'Residencial', icon: '🏠', color: '#5aa9e6',
        cost: 1500, upkeep: 10, housing: 100, energy: 2
    },
    factory: {
        name: 'Indústria', icon: '🏭', color: '#e57a5f',
        cost: 3000, upkeep: 30, jobs: 50, energy: 10, pollution: 8
    },
    solar: {
        name: 'Usina Solar', icon: '☀️', color: '#f5c542',
        cost: 3500, upkeep: 20, energyOut: 30
    },
    park: {
        name: 'Parque', icon: '🌳', color: '#4cc38a',
        cost: 2500, upkeep: 15, parkCoverage: 150, pollution: -3, energy: 0.5
    },
    recycle: {
        name: 'Reciclagem', icon: '♻️', color: '#a385e8',
        cost: 3500, upkeep: 25, recycleCapacity: 250, pollution: -2, energy: 3
    }
};

const BUILD_ORDER = ['house', 'factory', 'solar', 'park', 'recycle'];

// Eventos aparecem só quando fazem sentido para a situação da cidade (when)
const EVENT_TEMPLATES = [
    {
        id: 'move_out', icon: '🏠', title: 'Falta de moradia',
        description: 'Famílias reclamam que não há onde morar. Construa 2 casas novas.',
        types: ['house'], count: 2, days: 7,
        reward: { money: 800, happiness: 8 }, penalty: { money: -600, happiness: -10 },
        when: g => g.stats.housing - g.state.population < 30 || g.state.migrants > 20
    },
    {
        id: 'no_park', icon: '🌳', title: 'Pedido por áreas verdes',
        description: 'Os moradores querem um lugar para passear. Construa um parque novo.',
        types: ['park'], count: 1, days: 5,
        reward: { money: 600, happiness: 10 }, penalty: { happiness: -12 },
        when: g => g.stats.parkCoverage < 1
    },
    {
        id: 'pollution_complaint', icon: '🌫️', title: 'Queixa de poluição',
        description: 'O ar está pesado. Construa um parque ou um centro de reciclagem.',
        types: ['park', 'recycle'], count: 1, days: 5,
        reward: { money: 700, pollution: -8 }, penalty: { money: -500, happiness: -12 },
        when: g => g.state.pollution > 25
    },
    {
        id: 'energy_crisis', icon: '⚡', title: 'Rede elétrica no limite',
        description: 'O consumo está perto da produção. Construa uma usina solar.',
        types: ['solar'], count: 1, days: 6,
        reward: { money: 1500, happiness: 5 }, penalty: { money: -800, happiness: -10 },
        when: g => g.stats.energyProd - g.stats.energyCons < g.stats.energyProd * 0.25
    },
    {
        id: 'population_boom', icon: '👥', title: 'Boom populacional',
        description: 'A cidade virou notícia e muita gente quer se mudar. Construa 3 casas.',
        types: ['house'], count: 3, days: 8,
        reward: { money: 1200, migrants: 150 }, penalty: { happiness: -15 },
        when: g => g.state.happiness > 60
    },
    {
        id: 'job_crisis', icon: '💼', title: 'Crise de empregos',
        description: 'Há muitos desempregados. Construa uma indústria nova.',
        types: ['factory'], count: 1, days: 6,
        reward: { money: 1000, happiness: 8 }, penalty: { money: -700, happiness: -12 },
        when: g => g.stats.unemploymentRate > 0.2
    }
];

const EVENT_BY_ID = Object.fromEntries(EVENT_TEMPLATES.map(t => [t.id, t]));

// progress(game) devolve [valor atual, meta]
const MISSIONS = [
    { id: 'factory', text: 'Construa sua primeira indústria', reward: 3000,
      progress: g => [g.count('factory'), 1] },
    { id: 'parks', text: 'Tenha 3 parques na cidade', reward: 3000,
      progress: g => [g.count('park'), 3] },
    { id: 'pop500', text: 'Alcance 500 habitantes', reward: 4000,
      progress: g => [g.state.population, 500] },
    { id: 'jobs250', text: 'Tenha 250 trabalhadores empregados', reward: 4000,
      progress: g => [g.stats.employed, 250] },
    { id: 'happy75', text: 'Alcance 75% de felicidade', reward: 3500, unit: '%',
      progress: g => [Math.floor(g.state.happiness), 75] },
    { id: 'level3', text: 'Leve um edifício ao nível 3', reward: 3000,
      progress: g => [g.state.buildings.reduce((max, b) => Math.max(max, b.level), 0), 3] },
    { id: 'recycle60', text: 'Recicle 60% do lixo com 500+ habitantes', reward: 4000, unit: '%',
      progress: g => [g.state.population >= 500 ? Math.floor(g.stats.recyclingRate) : 0, 60] },
    { id: 'clean1000', text: 'Chegue a 1.000 habitantes com poluição abaixo de 30%', reward: 8000,
      progress: g => [g.state.pollution < 30 ? g.state.population : 0, 1000] }
];

const ENDINGS = {
    victory:   { icon: '🏆', title: 'Mandato concluído!', msg: 'Você governou EcoCity pelos 100 dias do mandato.' },
    pollution: { icon: '☠️', title: 'Colapso ambiental', msg: 'A poluição ficou em nível crítico por dias seguidos e a cidade precisou ser evacuada.' },
    happiness: { icon: '😡', title: 'Revolta popular', msg: 'Os moradores, revoltados com a gestão, tiraram você do cargo.' },
    blackout:  { icon: '🔌', title: 'Apagão total', msg: 'A cidade passou dias sem energia suficiente e parou de funcionar.' },
    debt:      { icon: '💸', title: 'Falência', msg: 'A prefeitura ficou no vermelho por tempo demais e perdeu o crédito.' },
    exodus:    { icon: '🏚️', title: 'Cidade fantasma', msg: 'Quase todos os moradores foram embora. Não sobrou cidade para governar.' }
};

/* ---------- 2. Utilitários ---------- */

const $ = id => document.getElementById(id);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const fmt = n => Math.round(n).toLocaleString('pt-BR');
const fmtDec = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const money = n => (n < 0 ? '−$' : '$') + fmt(Math.abs(n));
const signed = (n, suffix = '') => (n >= 0 ? '+' : '−') + fmtDec(Math.abs(n)) + suffix;
const levelMult = level => 1 + 0.5 * (level - 1);
const plural = (n, one, many) => `${fmt(n)} ${Math.round(n) === 1 ? one : many}`;

// Lista de efeitos de uma construção em um nível, para dicas e painel de seleção
function effectList(type, level = 1) {
    const d = BUILDINGS[type];
    const m = levelMult(level);
    const out = [];
    if (d.housing) out.push(['👥 Moradia', `+${fmt(d.housing * m)}`]);
    if (d.jobs) out.push(['💼 Empregos', `+${fmt(d.jobs * m)}`]);
    if (d.energyOut) out.push(['⚡ Gera', `${fmt(d.energyOut * m)} MW`]);
    if (d.energy) out.push(['⚡ Consome', `${fmtDec(d.energy * m)} MW`]);
    if (d.parkCoverage) out.push(['🌳 Lazer para', `${fmt(d.parkCoverage * m)} moradores`]);
    if (d.recycleCapacity) out.push(['♻️ Recicla lixo de', `${fmt(d.recycleCapacity * m)} moradores`]);
    if (d.pollution) out.push(['🌫️ Poluição', signed(d.pollution * m)]);
    out.push(['🔧 Manutenção', `${money(d.upkeep * m)}/dia`]);
    return out;
}

function effectsText(fx) {
    const parts = [];
    if (fx.money) parts.push(fx.money > 0 ? `+${money(fx.money)}` : money(fx.money));
    if (fx.happiness) parts.push(`${signed(fx.happiness)} 😊`);
    if (fx.pollution) parts.push(`${signed(fx.pollution)} 🌫️`);
    if (fx.migrants) parts.push(`+${fmt(fx.migrants)} 👥`);
    return parts.join(' · ');
}

/* ---------- 3. Jogo ---------- */

class Game {
    constructor() {
        this.ui = {
            running: false,
            over: false,
            speed: 0,
            lastSpeed: 1,
            timer: null,
            tool: null,
            selectedId: null,
            demolishArmed: false,
            hoverCell: null,
            justBuilt: null
        };
        this.state = Game.initialState();
        this.stats = this.computeStats();
        this.cells = [];

        this.buildMap();
        this.buildToolbar();
        this.bindEvents();
        this.showStartScreen();
    }

    static initialState() {
        return {
            version: 1,
            day: 1,
            money: CONFIG.startMoney,
            population: CONFIG.startPopulation,
            happiness: CONFIG.startHappiness,
            pollution: CONFIG.startPollution,
            migrants: 0,
            buildings: [],
            nextId: 1,
            tax: 'normal',
            awareness: 0,
            campaignCooldown: 0,
            campaignDays: 0,
            events: [],
            nextEventUid: 1,
            lastEventDay: 0,
            eventsResolved: 0,
            eventsFailed: 0,
            missionsDone: [],
            streaks: { pollution: 0, happiness: 0, blackout: 0, debt: 0 },
            lastBalance: 0
        };
    }

    /* ===== Ciclo de jogo ===== */

    newGame() {
        this.state = Game.initialState();
        // Cidade inicial: um bairro e uma usina
        this.addBuilding('house', 5, 4);
        this.addBuilding('solar', 7, 3);
        this.clearSave();
        this.begin();
        this.toast('Bem-vindo, prefeito! Comece criando empregos: a cidade ainda não tem nenhuma indústria.', 'info', 6000);
    }

    continueGame() {
        const saved = this.loadSave();
        if (!saved) return this.newGame();
        this.state = saved;
        this.begin();
        this.toast(`Partida retomada no dia ${this.state.day}.`, 'info');
    }

    begin() {
        Object.assign(this.ui, {
            running: true, over: false, tool: null, selectedId: null, demolishArmed: false, justBuilt: null
        });
        $('start-screen').classList.add('hidden');
        $('end-screen').classList.add('hidden');
        $('toasts').innerHTML = '';
        this.cells.forEach(c => { delete c.dataset.key; });
        this.fitMap();
        this.refresh();
        this.setSpeed(1);
    }

    setSpeed(speed) {
        if (!this.ui.running || this.ui.over) return;
        clearInterval(this.ui.timer);
        this.ui.timer = null;
        this.ui.speed = speed;
        if (speed > 0) {
            this.ui.lastSpeed = speed;
            this.ui.timer = setInterval(() => this.tick(), CONFIG.speeds[speed]);
        }
        this.renderSpeed();
    }

    togglePause() {
        this.setSpeed(this.ui.speed === 0 ? this.ui.lastSpeed : 0);
    }

    tick() {
        if (!this.ui.running || this.ui.over) return;
        const s = this.state;
        s.day++;

        // 1. Economia: receita de impostos menos manutenção
        let st = this.computeStats();
        s.money += st.balance;
        s.lastBalance = st.balance;

        // 2. Moradores chegando e saindo
        this.updatePopulation(st);
        st = this.stats = this.computeStats();

        // 3. Felicidade e poluição caminham em direção às suas metas
        s.happiness = clamp(s.happiness + (st.happinessTarget - s.happiness) * 0.25, 0, 100);
        s.pollution = clamp(s.pollution + (st.pollutionTarget - s.pollution) * 0.15, 0, 100);

        // 4. Campanha
        if (s.campaignDays > 0) s.campaignDays--;
        if (s.campaignCooldown > 0) s.campaignCooldown--;

        // 5. Eventos
        this.updateEvents();
        this.maybeSpawnEvent();

        this.stats = this.computeStats();
        if (this.checkGameOver()) return;

        this.refresh();
    }

    /* ===== Simulação ===== */

    computeStats() {
        const s = this.state;
        const st = {
            housing: 0, jobs: 0, energyProd: 0, energyCons: 0,
            parkCap: 0, recycleCap: 0, industryPollution: 0, greenReduction: 0, upkeep: 0
        };

        for (const b of s.buildings) {
            const d = BUILDINGS[b.type];
            const m = levelMult(b.level);
            st.upkeep += d.upkeep * m;
            st.housing += (d.housing || 0) * m;
            st.jobs += (d.jobs || 0) * m;
            st.energyProd += (d.energyOut || 0) * m;
            st.energyCons += (d.energy || 0) * m;
            st.parkCap += (d.parkCoverage || 0) * m;
            st.recycleCap += (d.recycleCapacity || 0) * m;
            if (d.pollution > 0) st.industryPollution += d.pollution * m;
            if (d.pollution < 0) st.greenReduction += -d.pollution * m;
        }

        st.housing = Math.floor(st.housing);
        st.jobs = Math.floor(st.jobs);

        const pop = s.population;
        st.workforce = Math.floor(pop * CONFIG.workforceRatio);
        st.employed = Math.min(st.workforce, st.jobs);
        st.unemployed = st.workforce - st.employed;
        st.unemploymentRate = st.workforce > 0 ? st.unemployed / st.workforce : 0;
        st.openJobs = st.jobs - st.employed;

        st.energyOk = st.energyProd >= st.energyCons;
        st.energyEfficiency = st.energyCons > 0 ? Math.min(1, st.energyProd / st.energyCons) : 1;
        st.energyShortage = 1 - st.energyEfficiency;               // 0 = sem falta, 1 = sem energia
        st.severeBlackout = st.energyShortage >= CONFIG.severeShortage;

        st.recyclingRate = pop > 0 ? clamp(st.recycleCap / pop * 100 + s.awareness, 0, 100) : 0;
        st.parkCoverage = pop > 0 ? Math.min(1, st.parkCap / pop) : 1;

        // Vizinhança: média do efeito de parques e indústrias ao redor das casas
        const houses = s.buildings.filter(b => b.type === 'house');
        st.neighborhood = houses.length
            ? clamp(houses.reduce((sum, h) => sum + this.neighborScore(h), 0) / houses.length, -10, 10)
            : 0;

        // Poluição: indústria + lixo não reciclado − áreas verdes
        const wastePollution = (pop / 100) * (1 - st.recyclingRate / 100 * 0.8);
        st.pollutionTarget = clamp(4 + st.industryPollution + wastePollution - st.greenReduction, 0, 100);

        // Felicidade: soma de fatores (exibida no tooltip do indicador)
        const tax = CONFIG.taxes[s.tax];
        const factors = [
            ['Base', 50],
            ['Áreas verdes', 25 * st.parkCoverage],
            ['Poluição', -s.pollution * 0.35],
            ['Desemprego', -20 * st.unemploymentRate],
            ['Falta de energia', -Math.min(25, st.energyShortage * 100)],
            ['Impostos', tax.happiness],
            ['Vizinhança', st.neighborhood],
            ['Fila por moradia', s.migrants > 0 ? -Math.min(10, s.migrants / Math.max(pop, 1) * 30) : 0],
            ['Campanha', s.campaignDays > 0 ? CONFIG.campaign.happiness : 0]
        ];
        st.happinessFactors = factors.filter(([, v]) => Math.abs(v) >= 0.5);
        st.happinessTarget = clamp(factors.reduce((sum, [, v]) => sum + v, 0), 0, 100);

        // Economia
        st.residentIncome = pop * CONFIG.incomePerResident * tax.mult;
        st.workerIncome = st.employed * CONFIG.incomePerWorker * st.energyEfficiency * tax.mult;
        st.balance = Math.round(st.residentIncome + st.workerIncome - st.upkeep);

        return st;
    }

    updatePopulation(st) {
        const s = this.state;

        // Cidades felizes e com vagas atraem gente nova (que entra numa fila por moradia)
        if (s.happiness >= 45) {
            const attract = (s.happiness - 40) / 60 + (st.openJobs > 0 ? 0.3 : 0);
            const arrivals = Math.round(attract * (10 + s.population * 0.05) * (0.6 + Math.random() * 0.8));
            s.migrants = Math.min(CONFIG.maxMigrantQueue, s.migrants + arrivals);
        }

        // Parte da fila desiste de esperar
        s.migrants = Math.floor(s.migrants * 0.92);

        // Quem tem casa disponível se muda
        const moveIn = clamp(st.housing - s.population, 0, s.migrants);
        s.population += moveIn;
        s.migrants -= moveIn;

        // Cidades infelizes perdem moradores
        if (s.happiness < 30) {
            const leaving = Math.ceil(s.population * 0.03);
            s.population -= leaving;
            if (s.day % 3 === 0) this.toast(`😞 ${plural(leaving, 'morador deixou', 'moradores deixaram')} a cidade por insatisfação.`, 'warn');
        }

        // Ninguém mora sem casa (ex.: depois de uma demolição)
        s.population = clamp(s.population, 0, st.housing);
    }

    neighborScore(house) {
        let score = 0;
        for (const o of this.state.buildings) {
            if (o === house) continue;
            if (Math.abs(o.col - house.col) <= 1 && Math.abs(o.row - house.row) <= 1) {
                if (o.type === 'park') score += 3;
                else if (o.type === 'factory') score -= 4;
            }
        }
        return score;
    }

    updateEvents() {
        for (const e of [...this.state.events]) {
            e.daysLeft--;
            if (e.daysLeft <= 0) this.resolveEvent(e, false, 'o prazo acabou');
        }
    }

    maybeSpawnEvent() {
        const s = this.state;
        if (s.day < 6 || s.events.length >= 2 || s.day - s.lastEventDay < 4) return;
        if (Math.random() > 0.2) return;

        const pool = EVENT_TEMPLATES.filter(t => !s.events.some(e => e.templateId === t.id) && t.when(this));
        if (!pool.length) return;

        const t = pool[Math.floor(Math.random() * pool.length)];
        s.events.push({ uid: s.nextEventUid++, templateId: t.id, progress: 0, daysLeft: t.days });
        s.lastEventDay = s.day;
        this.toast(`<strong>${t.icon} ${t.title}</strong><br>${t.description}`, 'warn', 6000);
    }

    progressEvents(type) {
        for (const e of [...this.state.events]) {
            const t = EVENT_BY_ID[e.templateId];
            if (!t.types.includes(type)) continue;
            e.progress++;
            if (e.progress >= t.count) this.resolveEvent(e, true);
        }
    }

    resolveEvent(e, success, reason = '') {
        const s = this.state;
        const t = EVENT_BY_ID[e.templateId];
        s.events = s.events.filter(x => x !== e);
        if (success) {
            this.applyEffects(t.reward);
            s.eventsResolved++;
            this.toast(`✅ <strong>${t.title}</strong> resolvido! ${effectsText(t.reward)}`, 'success');
        } else {
            this.applyEffects(t.penalty);
            s.eventsFailed++;
            this.toast(`❌ <strong>${t.title}</strong>: ${reason}. ${effectsText(t.penalty)}`, 'danger');
        }
    }

    applyEffects(fx) {
        const s = this.state;
        if (fx.money) s.money += fx.money;
        if (fx.happiness) s.happiness = clamp(s.happiness + fx.happiness, 0, 100);
        if (fx.pollution) s.pollution = clamp(s.pollution + fx.pollution, 0, 100);
        if (fx.migrants) s.migrants = Math.min(CONFIG.maxMigrantQueue, s.migrants + fx.migrants);
    }

    checkMissions() {
        const s = this.state;
        for (const m of MISSIONS) {
            if (s.missionsDone.includes(m.id)) continue;
            const [current, target] = m.progress(this);
            if (current >= target) {
                s.missionsDone.push(m.id);
                s.money += m.reward;
                this.toast(`🎯 Missão cumprida: <strong>${m.text}</strong> · +${money(m.reward)}`, 'success', 5000);
            }
        }
    }

    checkGameOver() {
        const s = this.state;
        const st = this.stats;
        const g = CONFIG.graceDays;
        const k = s.streaks;

        k.pollution = s.pollution >= CONFIG.limits.pollution ? k.pollution + 1 : 0;
        k.happiness = s.happiness <= CONFIG.limits.happiness ? k.happiness + 1 : 0;
        k.blackout = st.severeBlackout ? k.blackout + 1 : 0;
        k.debt = s.money < 0 ? k.debt + 1 : 0;

        if (k.pollution >= g.pollution) return this.endGame('pollution');
        if (k.happiness >= g.happiness) return this.endGame('happiness');
        if (k.blackout >= g.blackout) return this.endGame('blackout');
        if (k.debt >= g.debt) return this.endGame('debt');
        if (s.population < CONFIG.minPopulation) return this.endGame('exodus');
        if (s.day >= CONFIG.maxDays) return this.endGame('victory');

        // Avisos no primeiro dia de cada crise
        if (k.blackout === 1) this.toast('⚡ <strong>Apagões graves!</strong> Construa uma usina solar antes que a cidade pare.', 'danger', 6000);
        if (k.debt === 1) this.toast('💸 <strong>Orçamento negativo!</strong> Aumente os impostos ou demola construções caras.', 'danger', 6000);
        if (k.pollution === 1) this.toast('☠️ <strong>Poluição crítica!</strong> Construa parques e centros de reciclagem já.', 'danger', 6000);
        if (k.happiness === 1) this.toast('😡 <strong>Moradores à beira da revolta!</strong>', 'danger', 6000);
        return false;
    }

    computeScore() {
        const s = this.state;
        const st = this.stats;
        const parts = [
            { label: '🌿 Meio ambiente', value: 100 - s.pollution, weight: 0.2 },
            { label: '😊 Felicidade', value: s.happiness, weight: 0.2 },
            { label: '👥 População', value: Math.min(100, s.population / 15), weight: 0.25 },
            { label: '💼 Emprego', value: st.workforce ? st.employed / st.workforce * 100 : 0, weight: 0.15 },
            { label: '♻️ Reciclagem', value: st.recyclingRate, weight: 0.1 }
        ];
        let score = parts.reduce((sum, p) => sum + p.value * p.weight, 0);
        score += Math.min(5, s.eventsResolved);
        score += s.missionsDone.length / MISSIONS.length * 5;
        // Derrota: a nota é proporcional ao tempo de mandato cumprido
        if (s.day < CONFIG.maxDays) score *= s.day / CONFIG.maxDays;
        score = Math.round(clamp(score, 0, 100));
        const grade = score >= 85 ? 'S' : score >= 70 ? 'A' : score >= 55 ? 'B' : score >= 40 ? 'C' : score >= 25 ? 'D' : 'F';
        return { score, grade, parts };
    }

    endGame(reason) {
        this.ui.over = true;
        this.ui.running = false;
        clearInterval(this.ui.timer);
        this.ui.timer = null;
        this.clearSave();
        this.refresh();

        const ending = ENDINGS[reason];
        const { score, grade, parts } = this.computeScore();
        const best = this.getBest();
        const isRecord = score > best;
        if (isRecord) localStorage.setItem(CONFIG.bestKey, String(score));

        const s = this.state;
        const st = this.stats;
        $('end-icon').textContent = ending.icon;
        $('end-title').textContent = ending.title;
        $('end-msg').textContent = reason === 'victory'
            ? ending.msg
            : `${ending.msg} Você chegou ao dia ${s.day}.`;
        $('end-grade').textContent = grade;
        $('end-grade').className = `score-grade grade-${grade}`;
        $('end-score').textContent = score;
        $('end-best').textContent = isRecord ? '🏅 Novo recorde!' : best > 0 ? `Recorde: ${best}` : '';

        $('end-breakdown').innerHTML = parts.map(p => {
            const cls = p.value >= 60 ? 'good' : p.value >= 35 ? 'warn' : 'bad';
            return `<div>
                <div class="stat-head"><span>${p.label}</span><span class="stat-value">${fmt(p.value)}</span></div>
                <div class="meter"><div class="meter-fill ${cls}" style="width:${clamp(p.value, 0, 100)}%"></div></div>
            </div>`;
        }).join('');

        const items = [
            [fmt(s.population), 'habitantes'],
            [money(s.money), 'em caixa'],
            [`${fmt(s.happiness)}%`, 'felicidade'],
            [`${fmt(s.pollution)}%`, 'poluição'],
            [fmt(s.buildings.length), 'construções'],
            [`${fmt(st.employed)}/${fmt(st.workforce)}`, 'empregados'],
            [`${s.missionsDone.length}/${MISSIONS.length}`, 'missões'],
            [fmt(s.eventsResolved), 'eventos resolvidos']
        ];
        $('end-stats').innerHTML = items.map(([v, l]) => `<div><strong>${v}</strong><span>${l}</span></div>`).join('');

        $('end-screen').classList.remove('hidden');
        return true;
    }

    /* ===== Ações do jogador ===== */

    addBuilding(type, col, row) {
        const b = { id: this.state.nextId++, type, col, row, level: 1 };
        this.state.buildings.push(b);
        return b;
    }

    buildingAt(col, row) {
        return this.state.buildings.find(b => b.col === col && b.row === row);
    }

    count(type) {
        return this.state.buildings.filter(b => b.type === type).length;
    }

    selected() {
        return this.state.buildings.find(b => b.id === this.ui.selectedId) || null;
    }

    setTool(type) {
        if (!this.ui.running) return;
        this.ui.tool = type && this.ui.tool !== type ? type : null;
        if (this.ui.tool) this.ui.selectedId = null;
        this.updatePreview();
        this.renderToolbar();
        this.renderHint();
        this.renderMap();
        this.renderSelection();
    }

    onCellClick(col, row) {
        if (!this.ui.running) return;
        const b = this.buildingAt(col, row);
        if (this.ui.tool) {
            if (b) this.toast('Esse espaço já está ocupado.', 'warn', 2500);
            else this.place(this.ui.tool, col, row);
            return;
        }
        this.select(b ? b.id : null);
    }

    place(type, col, row) {
        const d = BUILDINGS[type];
        if (this.state.money < d.cost) {
            this.toast(`Dinheiro insuficiente: ${d.name} custa ${money(d.cost)}.`, 'danger', 3000);
            this.shake('treasury');
            return;
        }
        this.state.money -= d.cost;
        const b = this.addBuilding(type, col, row);
        this.ui.justBuilt = b.id;
        this.progressEvents(type);
        this.refresh();
        this.floater(col, row, `−${money(d.cost)}`, 'neg');
        this.updatePreview();
    }

    select(id) {
        this.ui.selectedId = id;
        this.ui.demolishArmed = false;
        this.renderMap();
        this.renderSelection();
        if (id && window.innerWidth <= 1020) $('panel-right').classList.add('open');
    }

    upgradeCost(b) {
        return Math.round(BUILDINGS[b.type].cost * 0.8 * b.level);
    }

    refundValue(b) {
        return Math.round(BUILDINGS[b.type].cost * CONFIG.demolishRefund * levelMult(b.level));
    }

    upgradeSelected() {
        const b = this.selected();
        if (!b || b.level >= CONFIG.maxLevel) return;
        const cost = this.upgradeCost(b);
        if (this.state.money < cost) {
            this.toast(`Dinheiro insuficiente: a melhoria custa ${money(cost)}.`, 'danger', 3000);
            this.shake('treasury');
            return;
        }
        this.state.money -= cost;
        b.level++;
        this.refresh();
        this.floater(b.col, b.row, `⬆ Nível ${b.level}`, 'pos');
        this.toast(`${BUILDINGS[b.type].icon} ${BUILDINGS[b.type].name} melhorado para o nível ${b.level}.`, 'success', 2500);
    }

    demolishSelected() {
        const b = this.selected();
        if (!b) return;
        // Primeiro clique arma, segundo confirma
        if (!this.ui.demolishArmed) {
            this.ui.demolishArmed = true;
            this.renderSelection();
            clearTimeout(this.demolishTimer);
            this.demolishTimer = setTimeout(() => {
                this.ui.demolishArmed = false;
                this.renderSelection();
            }, 3000);
            return;
        }
        clearTimeout(this.demolishTimer);
        const refund = this.refundValue(b);
        this.state.buildings = this.state.buildings.filter(x => x !== b);
        this.state.money += refund;
        this.ui.selectedId = null;
        this.ui.demolishArmed = false;
        this.refresh();
        this.floater(b.col, b.row, `+${money(refund)}`, 'pos');
    }

    setTax(level) {
        if (!this.ui.running || !CONFIG.taxes[level]) return;
        this.state.tax = level;
        this.refresh();
    }

    launchCampaign() {
        const s = this.state;
        const c = CONFIG.campaign;
        if (!this.ui.running || s.campaignCooldown > 0) return;
        if (s.money < c.cost) {
            this.toast(`Dinheiro insuficiente: a campanha custa ${money(c.cost)}.`, 'danger', 3000);
            this.shake('treasury');
            return;
        }
        s.money -= c.cost;
        s.campaignDays = c.duration;
        s.campaignCooldown = c.cooldown;
        s.awareness = Math.min(c.maxAwareness, s.awareness + c.awareness);
        this.toast('📢 Campanha lançada! Os moradores estão mais animados e reciclando mais.', 'success');
        this.refresh();
    }

    /* ===== Salvamento ===== */

    save() {
        try {
            localStorage.setItem(CONFIG.saveKey, JSON.stringify(this.state));
        } catch (e) { /* armazenamento indisponível: segue sem salvar */ }
    }

    loadSave() {
        try {
            const data = JSON.parse(localStorage.getItem(CONFIG.saveKey));
            if (data && data.version === 1 && Array.isArray(data.buildings) && data.day < CONFIG.maxDays) {
                return Object.assign(Game.initialState(), data);
            }
        } catch (e) { /* save corrompido */ }
        return null;
    }

    clearSave() {
        try { localStorage.removeItem(CONFIG.saveKey); } catch (e) { /* ignora */ }
    }

    getBest() {
        return Number(localStorage.getItem(CONFIG.bestKey)) || 0;
    }

    /* ===== Interface: montagem ===== */

    buildMap() {
        const map = $('map');
        map.style.setProperty('--cols', CONFIG.cols);
        map.style.setProperty('--rows', CONFIG.rows);
        for (let row = 0; row < CONFIG.rows; row++) {
            for (let col = 0; col < CONFIG.cols; col++) {
                const cell = document.createElement('div');
                cell.className = 'cell' + ((row + col) % 2 ? ' alt' : '');
                cell.dataset.col = col;
                cell.dataset.row = row;
                map.appendChild(cell);
                this.cells.push(cell);
            }
        }

        map.addEventListener('click', e => {
            const cell = e.target.closest('.cell');
            if (cell) this.onCellClick(+cell.dataset.col, +cell.dataset.row);
        });
        map.addEventListener('mouseover', e => {
            const cell = e.target.closest('.cell');
            if (cell === this.ui.hoverCell) return;
            this.ui.hoverCell = cell;
            this.updatePreview();
        });
        map.addEventListener('mouseleave', () => {
            this.ui.hoverCell = null;
            this.updatePreview();
        });
        map.addEventListener('contextmenu', e => {
            if (this.ui.tool) {
                e.preventDefault();
                this.setTool(null);
            }
        });

        new ResizeObserver(() => this.fitMap()).observe($('map-wrap'));
    }

    buildToolbar() {
        const bar = $('toolbar');
        bar.innerHTML = BUILD_ORDER.map((type, i) => {
            const d = BUILDINGS[type];
            return `<button class="tool" data-type="${type}" style="--b-color:${d.color}" title="${d.name} (tecla ${i + 1})">
                <span class="tool-key">${i + 1}</span>
                <span class="tool-icon">${d.icon}</span>
                <span class="tool-name">${d.name}</span>
                <span class="tool-cost">${money(d.cost)}</span>
            </button>`;
        }).join('');
        bar.addEventListener('click', e => {
            const btn = e.target.closest('.tool');
            if (btn) this.setTool(btn.dataset.type);
        });
        bar.addEventListener('mouseover', e => {
            const btn = e.target.closest('.tool');
            if (btn) this.renderHint(btn.dataset.type);
        });
        bar.addEventListener('mouseleave', () => this.renderHint());
        this.renderHint();
    }

    bindEvents() {
        $('btn-new').addEventListener('click', () => this.newGame());
        $('btn-continue').addEventListener('click', () => this.continueGame());
        $('btn-restart').addEventListener('click', () => this.newGame());

        document.querySelectorAll('.speed-btn').forEach(btn =>
            btn.addEventListener('click', () => this.setSpeed(Number(btn.dataset.speed))));

        $('tax-control').addEventListener('click', e => {
            const btn = e.target.closest('button[data-tax]');
            if (btn) this.setTax(btn.dataset.tax);
        });
        $('btn-campaign').addEventListener('click', () => this.launchCampaign());

        $('selection-card').addEventListener('click', e => {
            const act = e.target.closest('[data-act]')?.dataset.act;
            if (act === 'upgrade') this.upgradeSelected();
            if (act === 'demolish') this.demolishSelected();
            if (act === 'close') this.select(null);
        });

        $('events-list').addEventListener('click', e => {
            const uid = Number(e.target.closest('[data-refuse]')?.dataset.refuse);
            const ev = this.state.events.find(x => x.uid === uid);
            if (ev) {
                this.resolveEvent(ev, false, 'você recusou');
                this.refresh();
            }
        });

        // Painéis laterais em telas pequenas
        $('toggle-left').addEventListener('click', e => {
            e.stopPropagation();
            $('panel-right').classList.remove('open');
            $('panel-left').classList.toggle('open');
        });
        $('toggle-right').addEventListener('click', e => {
            e.stopPropagation();
            $('panel-left').classList.remove('open');
            $('panel-right').classList.toggle('open');
        });
        $('map-wrap').addEventListener('click', () => {
            $('panel-left').classList.remove('open');
            if (!this.ui.selectedId) $('panel-right').classList.remove('open');
        });

        document.addEventListener('keydown', e => {
            if (!this.ui.running || e.ctrlKey || e.metaKey || e.altKey) return;
            const index = Number(e.key) - 1;
            if (index >= 0 && index < BUILD_ORDER.length) {
                this.setTool(BUILD_ORDER[index]);
            } else if (e.key === ' ') {
                e.preventDefault();
                this.togglePause();
            } else if (e.key === 'Escape') {
                if (this.ui.tool) this.setTool(null);
                else this.select(null);
            }
        });

        // Pausa sozinho quando a aba fica em segundo plano
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.ui.running && this.ui.speed > 0) this.setSpeed(0);
        });
    }

    showStartScreen() {
        const saved = this.loadSave();
        const btn = $('btn-continue');
        btn.hidden = !saved;
        if (saved) btn.textContent = `▶ Continuar · Dia ${saved.day}`;
        const best = this.getBest();
        $('best-start').textContent = best > 0 ? `🏅 Seu recorde: ${best} pontos` : '';
        this.fitMap();
        this.refresh();
    }

    fitMap() {
        const rect = $('map-wrap').getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const size = Math.floor(Math.min((rect.width - 24) / CONFIG.cols, (rect.height - 24) / CONFIG.rows));
        $('map').style.setProperty('--cell', clamp(size, 30, 96) + 'px');
    }

    /* ===== Interface: renderização ===== */

    refresh() {
        this.stats = this.computeStats();
        if (this.ui.running) {
            this.checkMissions();
            this.stats = this.computeStats();
            // Salva também após ações do jogador, não só na virada do dia
            this.save();
        }
        this.renderTopbar();
        this.renderStats();
        this.renderLedger();
        this.renderControls();
        this.renderMap();
        this.renderToolbar();
        this.renderHint();
        this.renderSelection();
        this.renderEvents();
        this.renderMissions();
        this.renderAlerts();
    }

    renderTopbar() {
        const s = this.state;
        $('ui-day').textContent = s.day;
        $('ui-week').textContent = Math.ceil(s.day / 7);
        $('day-fill').style.width = `${s.day / CONFIG.maxDays * 100}%`;

        const moneyEl = $('ui-money');
        moneyEl.textContent = money(s.money);
        moneyEl.classList.toggle('negative', s.money < 0);

        const bal = this.stats.balance;
        const balEl = $('ui-balance');
        balEl.textContent = `${bal >= 0 ? '+' : '−'}${money(Math.abs(bal))}/dia`;
        balEl.className = `treasury-delta ${bal >= 0 ? 'up' : 'down'}`;
    }

    renderSpeed() {
        document.querySelectorAll('.speed-btn').forEach(btn =>
            btn.classList.toggle('active', Number(btn.dataset.speed) === this.ui.speed));
        $('map-area').classList.toggle('paused', this.ui.running && this.ui.speed === 0);
    }

    renderStats() {
        const s = this.state;
        const st = this.stats;
        const trend = (current, target, goodWhenUp) => {
            const diff = target - current;
            if (Math.abs(diff) < 1) return '<span>Estável</span>';
            const up = diff > 0;
            const good = up === goodWhenUp;
            return `<span class="${good ? 'up' : 'down'}">${up ? '▲' : '▼'} indo para ${fmt(target)}%</span>`;
        };
        const meter = (id, pct, cls) => {
            const el = $(id);
            el.style.width = `${clamp(pct, 0, 100)}%`;
            el.className = `meter-fill ${cls}`;
        };
        const level = (v, good, warn) => (v >= good ? 'good' : v >= warn ? 'warn' : 'bad');

        // População
        $('ui-population').textContent = fmt(s.population);
        meter('bar-population', st.housing ? s.population / st.housing * 100 : 0, 'info');
        $('sub-population').innerHTML = s.migrants > 0 && s.population >= st.housing
            ? `<span class="alert">${plural(s.migrants, 'pessoa', 'pessoas')} na fila por moradia</span>`
            : `Moradias: ${fmt(s.population)}/${fmt(st.housing)}`;

        // Felicidade
        $('ui-happiness').textContent = `${fmt(s.happiness)}%`;
        meter('bar-happiness', s.happiness, level(s.happiness, 60, 30));
        $('sub-happiness').innerHTML = trend(s.happiness, st.happinessTarget, true);
        $('stat-happiness').title = 'Fatores da felicidade:\n' +
            st.happinessFactors.map(([k, v]) => `${k}: ${signed(v)}`).join('\n');

        // Poluição
        $('ui-pollution').textContent = `${fmt(s.pollution)}%`;
        meter('bar-pollution', s.pollution, s.pollution < 35 ? 'good' : s.pollution < 65 ? 'warn' : 'bad');
        $('sub-pollution').innerHTML = trend(s.pollution, st.pollutionTarget, false);

        // Energia
        const usage = st.energyProd > 0 ? st.energyCons / st.energyProd * 100 : (st.energyCons > 0 ? 100 : 0);
        $('ui-energy').textContent = `${fmtDec(st.energyCons)}/${fmt(st.energyProd)} MW`;
        meter('bar-energy', usage, usage < 75 ? 'good' : usage <= 100 ? 'warn' : 'bad');
        $('sub-energy').innerHTML = st.energyOk
            ? `Sobram ${fmtDec(st.energyProd - st.energyCons)} MW`
            : `<span class="alert">Déficit de ${fmtDec(st.energyCons - st.energyProd)} MW!</span>`;

        // Empregos
        const employment = st.workforce ? st.employed / st.workforce * 100 : 100;
        $('ui-jobs').textContent = `${fmt(st.employed)}/${fmt(st.workforce)}`;
        meter('bar-jobs', employment, level(employment, 85, 60));
        $('sub-jobs').innerHTML = st.unemployed > 0
            ? `${plural(st.unemployed, 'desempregado', 'desempregados')}`
            : `${plural(st.openJobs, 'vaga aberta', 'vagas abertas')}`;

        // Reciclagem
        $('ui-recycling').textContent = `${fmt(st.recyclingRate)}%`;
        meter('bar-recycling', st.recyclingRate, level(st.recyclingRate, 60, 25));
        $('sub-recycling').textContent = s.awareness > 0
            ? `Inclui +${fmt(s.awareness)}% de conscientização`
            : 'Lixo reciclado pela cidade';
    }

    renderLedger() {
        const st = this.stats;
        const rows = [
            ['Impostos dos moradores', st.residentIncome],
            ['Impostos dos trabalhadores', st.workerIncome],
            ['Manutenção', -st.upkeep]
        ];
        $('ledger').innerHTML = rows.map(([k, v]) =>
            `<dt>${k}</dt><dd class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : ''}${money(v)}</dd>`).join('') +
            `<dt class="total">Saldo por dia</dt><dd class="total ${st.balance >= 0 ? 'pos' : 'neg'}">${st.balance >= 0 ? '+' : ''}${money(st.balance)}</dd>`;
    }

    renderControls() {
        const s = this.state;
        document.querySelectorAll('#tax-control button').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.tax === s.tax));
        $('tax-hint').textContent = CONFIG.taxes[s.tax].hint;

        const c = CONFIG.campaign;
        const btn = $('btn-campaign');
        if (s.campaignCooldown > 0) {
            btn.disabled = true;
            btn.textContent = `📢 Disponível em ${plural(s.campaignCooldown, 'dia', 'dias')}`;
        } else {
            btn.disabled = s.money < c.cost;
            btn.textContent = `📢 Lançar campanha · ${money(c.cost)}`;
        }
    }

    renderMap() {
        const byCell = new Map(this.state.buildings.map(b => [b.row * CONFIG.cols + b.col, b]));
        this.cells.forEach((cell, i) => {
            const b = byCell.get(i);
            const selected = !!b && b.id === this.ui.selectedId;
            const key = b ? `${b.id}:${b.type}:${b.level}:${selected}` : '';
            if (cell.dataset.key === key && b?.id !== this.ui.justBuilt) return;
            cell.dataset.key = key;
            cell.classList.toggle('has-building', !!b);
            cell.classList.toggle('selected', selected);
            if (!b) {
                cell.innerHTML = '';
                cell.removeAttribute('title');
                return;
            }
            const d = BUILDINGS[b.type];
            cell.style.setProperty('--b-color', d.color);
            cell.title = `${d.name} · nível ${b.level}`;
            const anim = b.id === this.ui.justBuilt ? ' just-built' : '';
            cell.innerHTML = `<div class="building${anim}">
                <span class="b-icon">${d.icon}</span>
                ${b.level > 1 ? `<span class="b-level">${b.level}</span>` : ''}
            </div>`;
        });
        this.ui.justBuilt = null;

        const map = $('map');
        map.style.setProperty('--smog', (this.state.pollution / 100).toFixed(2));
        map.classList.toggle('placing', !!this.ui.tool);
    }

    updatePreview() {
        this.cells.forEach(c => {
            c.classList.remove('preview-ok', 'preview-bad');
            delete c.dataset.ghost;
        });
        const cell = this.ui.hoverCell;
        if (!cell || !this.ui.tool || !this.ui.running) return;
        const d = BUILDINGS[this.ui.tool];
        const occupied = !!this.buildingAt(+cell.dataset.col, +cell.dataset.row);
        const ok = !occupied && this.state.money >= d.cost;
        this.renderHint();
        cell.classList.add(ok ? 'preview-ok' : 'preview-bad');
        if (!occupied) cell.dataset.ghost = d.icon;
    }

    renderToolbar() {
        document.querySelectorAll('.tool').forEach(btn => {
            const type = btn.dataset.type;
            btn.classList.toggle('active', this.ui.tool === type);
            btn.classList.toggle('cant-afford', this.state.money < BUILDINGS[type].cost);
        });
    }

    renderHint(hoverType) {
        const type = hoverType || this.ui.tool;
        const el = $('tool-hint');
        if (!type) {
            el.innerHTML = '<span>Escolha uma construção (teclas <kbd>1</kbd>–<kbd>5</kbd>) e clique em um espaço livre. Clique num edifício para melhorar ou demolir.</span>';
            return;
        }
        const d = BUILDINGS[type];
        const fx = effectList(type).map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('');
        const neighbor = type === 'park' ? '<span>🏘️ Casas vizinhas <b>+3 😊</b></span>'
            : type === 'factory' ? '<span>🏘️ Casas vizinhas <b>−4 😊</b></span>' : '';
        const action = this.ui.tool === type
            ? '<em>Clique no mapa para construir · <kbd>Esc</kbd> cancela</em>'
            : '';
        // Avisa se a construção vai deixar a cidade sem energia
        const st = this.stats;
        const willBlackout = d.energy && st.energyCons + d.energy > st.energyProd;
        const warning = willBlackout
            ? `<span class="hint-warn">⚠️ Vai faltar energia: construa uma usina solar antes</span>`
            : '';
        el.innerHTML = `<strong>${d.icon} ${d.name} · ${money(d.cost)}</strong>${fx}${neighbor}${warning}${action}`;
    }

    renderSelection() {
        const card = $('selection-card');
        const b = this.selected();
        if (!b) {
            card.hidden = true;
            card.innerHTML = '';
            return;
        }
        const d = BUILDINGS[b.type];
        const isMax = b.level >= CONFIG.maxLevel;
        const cost = this.upgradeCost(b);
        const stars = '★'.repeat(b.level) + '☆'.repeat(CONFIG.maxLevel - b.level);
        const fx = effectList(b.type, b.level).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

        let note = '';
        if (b.type === 'house') {
            const n = this.neighborScore(b);
            note = n === 0
                ? 'Vizinhança neutra. Parques ao redor deixam os moradores mais felizes.'
                : `Vizinhança: <span class="${n > 0 ? 'up' : 'down'}">${signed(n)} de felicidade</span> (parques +3, indústrias −4).`;
        } else if (!isMax) {
            note = 'Melhorar aumenta todos os efeitos em 50%, incluindo a manutenção.';
        }

        card.hidden = false;
        card.innerHTML = `
            <div class="sel-head" style="--b-color:${d.color}">
                <span class="sel-icon">${d.icon}</span>
                <div>
                    <h4>${d.name}</h4>
                    <div class="sel-level">${stars} Nível ${b.level}</div>
                </div>
                <button class="icon-btn small" data-act="close" aria-label="Fechar">✕</button>
            </div>
            <dl class="fx">${fx}</dl>
            ${note ? `<p class="sel-note">${note}</p>` : ''}
            <div class="sel-actions">
                <button class="btn btn-primary" data-act="upgrade" ${isMax || this.state.money < cost ? 'disabled' : ''}>
                    ${isMax ? 'Nível máximo' : `⬆ Melhorar para nível ${b.level + 1} · ${money(cost)}`}
                </button>
                <button class="btn btn-danger ${this.ui.demolishArmed ? 'armed' : ''}" data-act="demolish">
                    ${this.ui.demolishArmed ? 'Clique de novo para confirmar' : `Demolir · reembolso ${money(this.refundValue(b))}`}
                </button>
            </div>`;
    }

    renderEvents() {
        const list = $('events-list');
        const events = this.state.events;
        $('events-count').textContent = events.length;
        if (!events.length) {
            list.innerHTML = '<p class="empty">Nenhum evento no momento. 🌤️</p>';
            return;
        }
        list.innerHTML = events.map(e => {
            const t = EVENT_BY_ID[e.templateId];
            const pct = e.progress / t.count * 100;
            return `<article class="event ${e.daysLeft <= 2 ? 'urgent' : ''}">
                <header>
                    <span class="event-title">${t.icon} ${t.title}</span>
                    <span class="event-timer">${plural(e.daysLeft, 'dia', 'dias')}</span>
                </header>
                <p>${t.description}</p>
                <div class="event-progress">
                    <div class="meter"><div class="meter-fill warn" style="width:${pct}%"></div></div>
                    <span>${e.progress}/${t.count}</span>
                </div>
                <div class="event-foot">
                    <span class="event-reward">🎁 ${effectsText(t.reward)}</span>
                    <button class="btn btn-ghost small" data-refuse="${e.uid}">Recusar</button>
                </div>
                <div class="event-penalty">Se falhar ou recusar: ${effectsText(t.penalty)}</div>
            </article>`;
        }).join('');
    }

    renderMissions() {
        const done = new Set(this.state.missionsDone);
        $('missions-count').textContent = `${done.size}/${MISSIONS.length}`;
        const ordered = [...MISSIONS.filter(m => !done.has(m.id)), ...MISSIONS.filter(m => done.has(m.id))];
        $('missions-list').innerHTML = ordered.map(m => {
            const isDone = done.has(m.id);
            let progress = '';
            if (!isDone) {
                const [cur, target] = m.progress(this);
                const unit = m.unit || '';
                progress = `<div class="mission-progress">
                    <div class="meter"><div class="meter-fill" style="width:${clamp(cur / target * 100, 0, 100)}%"></div></div>
                    <span>${fmt(Math.min(cur, target))}${unit}/${fmt(target)}${unit}</span>
                </div>`;
            }
            return `<div class="mission ${isDone ? 'done' : ''}">
                <div class="mission-row">
                    <span class="mission-text">${m.text}</span>
                    <span class="mission-reward">${money(m.reward)}</span>
                </div>
                ${progress}
            </div>`;
        }).join('');
    }

    renderAlerts() {
        const s = this.state;
        const st = this.stats;
        const g = CONFIG.graceDays;
        const k = s.streaks;
        const alerts = [];
        const left = (grace, streak) => plural(grace - streak, 'dia', 'dias');

        if (this.ui.running) {
            if (k.pollution > 0) alerts.push(['danger', `☠️ Poluição crítica! Colapso em ${left(g.pollution, k.pollution)}`]);
            else if (s.pollution >= 70) alerts.push(['warn', '🌫️ Poluição alta: construa parques e reciclagem']);

            if (k.blackout > 0) alerts.push(['danger', `⚡ Apagões graves! Cidade para em ${left(g.blackout, k.blackout)}`]);
            else if (!st.energyOk) alerts.push(['warn', `⚡ Energia insuficiente (falta ${fmt(st.energyShortage * 100)}%): construa uma usina solar`]);

            if (k.happiness > 0) alerts.push(['danger', `😡 Revolta em ${left(g.happiness, k.happiness)}!`]);
            else if (s.happiness < 30) alerts.push(['warn', `😞 Moradores infelizes estão indo embora (${fmt(s.population)} restantes)`]);

            if (s.money < 0) alerts.push(['danger', `💸 Orçamento negativo! Falência em ${left(g.debt, k.debt)}`]);
            else if (st.balance < 0) alerts.push(['warn', `📉 A cidade gasta mais do que arrecada (${money(st.balance)}/dia)`]);
        }

        $('alerts').innerHTML = alerts.map(([type, text]) => `<div class="alert-chip ${type}">${text}</div>`).join('');
    }

    /* ===== Efeitos visuais ===== */

    toast(message, type = 'info', duration = 3800) {
        const box = $('toasts');
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.innerHTML = message;
        box.appendChild(el);
        while (box.children.length > 4) box.firstElementChild.remove();
        setTimeout(() => {
            el.classList.add('out');
            setTimeout(() => el.remove(), 300);
        }, duration);
    }

    floater(col, row, text, kind) {
        const cell = this.cells[row * CONFIG.cols + col];
        if (!cell) return;
        const f = document.createElement('div');
        f.className = `floater ${kind}`;
        f.textContent = text;
        cell.appendChild(f);
        setTimeout(() => f.remove(), 1100);
    }

    shake(id) {
        const el = $(id);
        el.classList.remove('shake');
        void el.offsetWidth; // reinicia a animação
        el.classList.add('shake');
    }
}

let game;
document.addEventListener('DOMContentLoaded', () => {
    game = new Game();
});
