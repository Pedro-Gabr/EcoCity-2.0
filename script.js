'use strict';

/* =========================================================
   EcoCity 2.0 — Simulador de Sustentabilidade
   ---------------------------------------------------------
   Estrutura:
   1. Configuração e dados (construções, tecnologias, eventos, missões)
   2. Utilitários e geração do terreno
   3. Classe Game: simulação, ações do jogador e interface
   ========================================================= */

/* ---------- 1. Configuração ---------- */

const CONFIG = {
    maxDays: 100,
    cols: 16,
    rows: 11,
    speeds: { 1: 2500, 2: 1250, 3: 600 },   // ms por dia
    maxLevel: 3,
    startPopulation: 100,
    startTrust: 40,
    startDiscontent: 28,
    startPollution: 8,
    trustRate: 0.08,                        // confiança muda devagar (guarda a memória das promessas)
    discontentRate: 0.2,                    // insatisfação reage rápido aos problemas
    decreeCooldown: 6,                      // dias entre um decreto e outro
    promiseCooldown: 4,
    promise: { make: 4, kept: { trust: 12, discontent: -6 }, broken: { trust: -14, discontent: 6 } },
    flood: { rumor: 30, forecast: 50, warning: 70, day: 85, risk: [0, 0.2, 0.45, 0.8] },
    workforceRatio: 0.6,                    // fração dos moradores que trabalha
    incomePerResident: 0.9,                 // $/dia por morador
    incomePerWorker: 1.8,                   // $/dia extra por trabalhador empregado
    costGrowth: 0.04,                       // cada edifício do mesmo tipo encarece o próximo em 4%
    maxCostMult: 1.8,
    fullCity: 1000,                         // tamanho em que meio ambiente e natureza contam 100% na nota
    minPopulation: 20,                      // abaixo disso a cidade vira "fantasma"
    severeShortage: 0.2,                    // falta de energia que conta para o apagão total
    demolishRefund: 0.4,
    clearForestCost: 400,                   // custo extra para construir sobre a mata
    forestAbsorb: 0.12,                     // poluição absorvida por área de mata
    maxMigrantQueue: 500,
    seasonLength: 25,
    shopCustomers: 150,                     // clientes para um comércio lucrar 100%
    loan: { amount: 5000, payment: 200, days: 30 },
    campaign: { cost: 1000, cooldown: 8, duration: 5, awareness: 5, maxAwareness: 25 },
    taxes: {
        low:    { mult: 0.7, happiness: 8,   hint: 'Arrecadação −30%, mas a confiança na prefeitura sobe (+8).' },
        normal: { mult: 1.0, happiness: 0,   hint: 'Arrecadação padrão, sem efeito no humor da cidade.' },
        high:   { mult: 1.4, happiness: -12, hint: 'Arrecadação +40%, mas a insatisfação sobe (+12).' }
    },
    difficulties: {
        easy:   { name: 'Fácil',   money: 15000, eventRate: 0.7,  upkeep: 0.85, income: 1.1,  score: 0.9 },
        normal: { name: 'Normal',  money: 10000, eventRate: 1,    upkeep: 1,    income: 1,    score: 1 },
        hard:   { name: 'Difícil', money: 7000,  eventRate: 1.35, upkeep: 1.15, income: 0.85, score: 1.1 }
    },
    // Limites que levam à derrota se mantidos por "graceDays" dias seguidos
    limits: { pollution: 90, discontent: 85, trust: 10 },
    graceDays: { pollution: 3, discontent: 3, trust: 3, blackout: 5, debt: 7 },
    saveKey: 'ecocity2-save-v3',
    bestKey: 'ecocity2-best-v2',
    prefsKey: 'ecocity2-prefs'
};

const SEASONS = [
    { name: 'Verão',     the: 'o', icon: '☀️', solar: 1.2,  wind: 0.9,  demand: 1.1,  note: 'ar-condicionado em alta: consumo +10%' },
    { name: 'Outono',    the: 'o', icon: '🍂', solar: 1.0,  wind: 1.15, demand: 1.0,  note: 'ventos mais fortes: eólicas +15%' },
    { name: 'Inverno',   the: 'o', icon: '❄️', solar: 0.75, wind: 1.25, demand: 1.15, note: 'solar −25% e consumo +15%' },
    { name: 'Primavera', the: 'a', icon: '🌸', solar: 1.05, wind: 1.0,  demand: 1.0,  note: 'clima ameno' }
];

const BUILDINGS = {
    house: {
        name: 'Residencial', icons: ['🏠', '🏘️', '🏢'], color: '#5aa9e6',
        cost: 1200, upkeep: 6, housing: 60, energy: 1.5,
        desc: 'Moradia. Vale mais perto de parques, escolas, hospitais, comércio e natureza.'
    },
    shop: {
        name: 'Comércio', icons: ['🏪', '🏬', '🏬'], color: '#f29e4c',
        cost: 2000, upkeep: 8, jobs: 25, energy: 2, commerce: 45,
        desc: 'Lucra conforme os moradores por perto e valoriza as casas ao redor.'
    },
    factory: {
        name: 'Indústria', icons: ['🏭'], color: '#e57a5f',
        cost: 3000, upkeep: 20, jobs: 60, energy: 8, pollution: 7, production: 50,
        desc: 'Muitos empregos e lucro, mas polui e incomoda as casas ao lado.'
    },
    coal: {
        name: 'Termelétrica', icons: ['🛢️'], color: '#8d7a6b',
        cost: 2500, upkeep: 20, jobs: 15, energyOut: 45, pollution: 12,
        desc: 'Energia barata e farta, porém muito poluente.'
    },
    solar: {
        name: 'Usina Solar', icons: ['☀️'], color: '#f5c542',
        cost: 4000, upkeep: 12, energyOut: 22, source: 'solar',
        desc: 'Energia limpa. Rende menos no inverno.'
    },
    wind: {
        name: 'Eólica', icons: ['🌬️'], color: '#7fd1d8',
        cost: 4500, upkeep: 14, energyOut: 24, source: 'wind', tech: 'wind',
        desc: 'Energia limpa. Rende 50% mais ao lado da água.'
    },
    park: {
        name: 'Parque', icons: ['🌳'], color: '#4cc38a',
        cost: 1500, upkeep: 8, energy: 0.3, pollution: -2.5,
        desc: 'Reduz a poluição e valoriza as casas ao redor.'
    },
    recycle: {
        name: 'Reciclagem', icons: ['♻️'], color: '#a385e8',
        cost: 3500, upkeep: 18, jobs: 10, energy: 2, recycleCapacity: 300, pollution: -1.5,
        desc: 'Recicla o lixo de 300 moradores.'
    },
    school: {
        name: 'Escola', icons: ['🏫'], color: '#e58fc0',
        cost: 4000, upkeep: 22, jobs: 15, energy: 2, research: 1,
        desc: 'Valoriza as casas ao redor e gera pontos de inovação.'
    },
    hospital: {
        name: 'Hospital', icons: ['🏥'], color: '#ef6f7a',
        cost: 5000, upkeep: 30, jobs: 25, energy: 3, minPop: 300,
        desc: 'Valoriza as casas ao redor e protege contra surtos de doença.'
    },
    dike: {
        name: 'Dique', icons: ['🧱'], color: '#b8926a',
        cost: 1500, upkeep: 4, protect: 3, needsWater: true, flag: 'floodKnown',
        desc: 'Protege da enchente as quadras num raio de 3. Precisa ficar na margem.'
    }
};

const BUILD_ORDER = ['house', 'shop', 'factory', 'coal', 'solar', 'wind', 'park', 'recycle', 'school', 'hospital', 'dike'];
const BUILD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'];

// Como cada construção afeta as casas por perto. Serviços ganham +1 de alcance por nível.
const NEIGHBOR = {
    park:     { radius: 2, value: 6,  label: 'Parque',       icon: '🌳' },
    school:   { radius: 3, value: 5,  label: 'Escola',       icon: '🏫' },
    hospital: { radius: 3, value: 5,  label: 'Hospital',     icon: '🏥' },
    shop:     { radius: 2, value: 3,  label: 'Comércio',     icon: '🏪' },
    factory:  { radius: 1, value: -6, label: 'Indústria',    icon: '🏭', nuisance: true },
    coal:     { radius: 2, value: -8, label: 'Termelétrica', icon: '🛢️', nuisance: true }
};
const NATURE = { water: ['Beira-rio', 3], forest: ['Mata ao lado', 2] };

const TECHS = [
    { id: 'wind',           icon: '🌬️', name: 'Energia eólica',             cost: 6,  desc: 'Libera turbinas eólicas.' },
    { id: 'efficientHomes', icon: '💡', name: 'Casas eficientes',           cost: 8,  desc: 'Moradias gastam 40% menos energia.' },
    { id: 'recyclePlus',    icon: '🗂️', name: 'Coleta seletiva',            cost: 8,  desc: 'Reciclagem atende 50% mais moradores.' },
    { id: 'solarPlus',      icon: '🔆', name: 'Painéis de alta eficiência', cost: 10, desc: 'Usinas solares produzem 40% mais.' },
    { id: 'buses',          icon: '🚌', name: 'Ônibus elétricos',           cost: 10, desc: 'Poluição do trânsito cai pela metade.' },
    { id: 'creative',       icon: '🎨', name: 'Economia criativa',          cost: 10, desc: 'Comércio lucra 50% mais.' },
    { id: 'filters',        icon: '🧪', name: 'Filtros industriais',        cost: 12, desc: 'Indústrias e termelétricas poluem 40% menos.' },
    { id: 'smartGrid',      icon: '🔌', name: 'Rede inteligente',           cost: 12, desc: 'Consumo de energia da cidade −15%.' },
    { id: 'drainage',       icon: '🌧️', name: 'Drenagem urbana',            cost: 10, desc: 'Danos da enchente caem pela metade.' },
    { id: 'greenRoofs',     icon: '🌿', name: 'Telhados verdes',            cost: 14, desc: '+4 de confiança e −3 de poluição.' }
];

// Decretos: não dá para voltar atrás. Cada par é uma escolha entre progresso e preservação.
const DECREE_PAIRS = { trabalho: 'Trabalho', licencas: 'Licenças', transito: 'Trânsito', radical: 'Medida extrema' };
const DECREES = [
    { id: 'longShifts', pair: 'trabalho', path: 'progress', icon: '⏱️', name: 'Jornada estendida',
      gain: 'Indústria e comércio lucram 30% mais.', cost: '+4 de insatisfação permanente.', impulse: { happiness: -4 } },
    { id: 'cooperatives', pair: 'trabalho', path: 'preservation', icon: '🤲', name: 'Cooperativas de trabalho',
      gain: 'O desemprego irrita pela metade e a confiança sobe 3.', cost: 'Indústria produz 10% menos.', impulse: { happiness: 4 } },
    { id: 'fastLicense', pair: 'licencas', path: 'progress', icon: '📝', name: 'Licenciamento expresso',
      gain: 'Construções custam 20% menos e desmatar não tem custo extra.', cost: '+2 de poluição permanente.' },
    { id: 'riparian', pair: 'licencas', path: 'preservation', icon: '🌿', name: 'Mata ciliar protegida',
      gain: 'Matas absorvem 50% mais poluição e a enchente causa menos danos.', cost: 'Proibido construir na margem da água, exceto diques.', impulse: { happiness: 3 } },
    { id: 'cars', pair: 'transito', path: 'progress', icon: '🚗', name: 'Incentivo ao carro',
      gain: 'Comércio lucra 25% mais e a confiança sobe 3.', cost: 'O trânsito polui 50% mais.' },
    { id: 'rodizio', pair: 'transito', path: 'preservation', icon: '🚦', name: 'Rodízio de veículos',
      gain: 'O trânsito polui 40% menos.', cost: 'Comércio lucra 10% menos e +4 de insatisfação.' },
    { id: 'austerity', pair: 'radical', path: 'progress', requires: 2, icon: '✂️', name: 'Corte de serviços',
      gain: 'A manutenção de tudo cai 25%.', cost: '+5 de insatisfação permanente.', impulse: { happiness: -6 } },
    { id: 'greenTax', pair: 'radical', path: 'preservation', requires: 2, icon: '💚', name: 'Imposto verde',
      gain: 'Cada indústria e termelétrica paga $30/dia e polui 20% menos.', cost: 'Indústria produz 15% menos.', impulse: { happiness: 5 } }
];
const DECREE_BY_ID = Object.fromEntries(DECREES.map(d => [d.id, d]));
const PATHS = { progress: '⚙️ Progresso', preservation: '🌿 Preservação' };

// Promessas: o prefeito escolhe uma meta e um prazo. Cumprir dá confiança; quebrar custa caro.
const PROMISES = [
    { id: 'pollution', icon: '💨', days: 10,
      make: g => ({ target: Math.max(15, Math.floor(g.state.pollution) - 10) }),
      text: p => `Poluição abaixo de ${p.target}%`,
      done: (g, p) => g.state.pollution < p.target,
      valid: g => g.state.pollution > 22 },
    { id: 'housing', icon: '🏠', days: 8, text: () => 'Zerar a fila por moradia',
      done: g => g.state.migrants <= 5, valid: g => g.state.migrants > 25 },
    { id: 'jobs', icon: '💼', days: 8, text: () => 'Desemprego abaixo de 5%',
      done: g => g.stats.unemploymentRate < 0.05, valid: g => g.stats.unemploymentRate > 0.12 },
    { id: 'parks', icon: '🌳', days: 12, text: () => 'Parque perto de 90% das casas',
      done: g => g.stats.coverage.park >= 0.9, valid: g => g.stats.coverage.park < 0.75 },
    { id: 'schools', icon: '🏫', days: 12, text: () => 'Escola perto de 70% das casas',
      done: g => g.stats.coverage.school >= 0.7, valid: g => g.stats.coverage.school < 0.5 && g.state.population >= 200 },
    { id: 'clean', icon: '☀️', days: 12, text: () => 'Toda a energia vinda de fontes limpas',
      done: g => g.count('coal') === 0 && g.stats.cleanEnergy >= g.stats.energyCons,
      valid: g => g.count('coal') > 0 || g.stats.cleanEnergy < g.stats.energyCons },
    { id: 'recycle', icon: '♻️', days: 10, text: () => 'Reciclar 50% do lixo',
      done: g => g.stats.recyclingRate >= 50, valid: g => g.stats.recyclingRate < 35 && g.state.population >= 250 },
    { id: 'flood', icon: '🧱', days: 14, text: () => 'Proteger 80% das casas na beira da água',
      done: g => g.floodProtection() >= 0.8,
      valid: g => g.state.flags.floodKnown && g.state.day < CONFIG.flood.day - 3 && g.floodProtection() < 0.6 }
];
const PROMISE_BY_ID = Object.fromEntries(PROMISES.map(p => [p.id, p]));
const TECH_BY_ID = Object.fromEntries(TECHS.map(t => [t.id, t]));

// Efeitos temporários (duram alguns dias)
const MODIFIERS = {
    campaign:    { icon: '📢', name: 'Campanha ambiental', happiness: 10 },
    festival:    { icon: '🎉', name: 'Festival',           happiness: 12 },
    heatwave:    { icon: '🥵', name: 'Onda de calor',      demand: 1.3 },
    importPower: { icon: '🔌', name: 'Energia importada',  energy: 40 },
    rationing:   { icon: '🔋', name: 'Racionamento',       happiness: -6, demand: 0.8 },
    strike:      { icon: '✊', name: 'Greve na indústria', production: 0 },
    flu:         { icon: '🤒', name: 'Surto de gripe',     happiness: -8 },
    tourism:     { icon: '📸', name: 'Turismo em alta',    commerce: 1.5 }
};

// Pedidos da população: construir algo até o prazo
const EVENT_TEMPLATES = [
    {
        id: 'move_out', icon: '🏠', title: 'Falta de moradia',
        description: 'Famílias reclamam que não há onde morar. Construa 2 casas novas.',
        types: ['house'], count: 2, days: 7,
        reward: { money: 800, happiness: 6 }, penalty: { money: -600, happiness: -10 },
        when: g => g.stats.housing - g.state.population < 30 || g.state.migrants > 30
    },
    {
        id: 'no_park', icon: '🌳', title: 'Pedido por áreas verdes',
        description: 'Os moradores querem um lugar para passear. Construa um parque.',
        types: ['park'], count: 1, days: 6,
        reward: { money: 600, happiness: 8 }, penalty: { happiness: -10 },
        when: g => g.stats.coverage.park < 0.5
    },
    {
        id: 'pollution_complaint', icon: '💨', title: 'Queixa de poluição',
        description: 'O ar está pesado. Construa um parque ou um centro de reciclagem.',
        types: ['park', 'recycle'], count: 1, days: 5,
        reward: { money: 700, pollution: -8 }, penalty: { money: -500, happiness: -12 },
        when: g => g.state.pollution > 30
    },
    {
        id: 'energy_crisis', icon: '⚡', title: 'Rede elétrica no limite',
        description: 'O consumo está perto da produção. Construa uma usina solar ou eólica.',
        types: ['solar', 'wind'], count: 1, days: 6,
        reward: { money: 1500, happiness: 5 }, penalty: { money: -800, happiness: -10 },
        when: g => g.stats.energyProd - g.stats.energyCons < g.stats.energyProd * 0.2
    },
    {
        id: 'job_crisis', icon: '💼', title: 'Crise de empregos',
        description: 'Há muitos desempregados. Construa uma indústria ou um comércio.',
        types: ['factory', 'shop'], count: 1, days: 6,
        reward: { money: 1000, happiness: 8 }, penalty: { money: -700, happiness: -12 },
        when: g => g.stats.unemploymentRate > 0.2
    },
    {
        id: 'school_demand', icon: '🏫', title: 'Crianças sem escola',
        description: 'Pais pedem uma escola perto de casa. Construa uma escola.',
        types: ['school'], count: 1, days: 8,
        reward: { money: 1500, research: 3 }, penalty: { happiness: -12 },
        when: g => g.state.population >= 250 && g.stats.coverage.school < 0.5
    },
    {
        id: 'hospital_demand', icon: '🏥', title: 'Filas na saúde',
        description: 'Os postos de saúde estão lotados. Construa um hospital.',
        types: ['hospital'], count: 1, days: 9,
        reward: { money: 2000, happiness: 8 }, penalty: { happiness: -14 },
        when: g => g.state.population >= 400 && g.stats.coverage.hospital < 0.4
    }
];
const EVENT_BY_ID = Object.fromEntries(EVENT_TEMPLATES.map(t => [t.id, t]));

// Dilemas: o jogo pausa e o prefeito escolhe
const DECISIONS = [
    {
        id: 'mining', icon: '⛏️', title: 'Proposta de mineradora',
        text: 'Uma mineradora quer explorar a mata da região e oferece $6.000 à prefeitura.',
        when: g => g.forestCount() >= 6,
        choices: [
            { label: 'Aceitar a oferta', fx: { money: 6000, pollution: 5 }, note: '3 áreas de mata serão derrubadas',
              run: g => g.clearRandomForests(3), news: 'Prefeitura libera mineração e mata é derrubada' },
            { label: 'Recusar', fx: { happiness: 4 }, news: 'Prefeito recusa mineradora e é aplaudido por ambientalistas' }
        ]
    },
    {
        id: 'festival', icon: '🎉', title: 'Festival de música',
        text: 'Produtores querem fazer um grande festival na cidade, mas pedem apoio da prefeitura.',
        when: g => g.state.population >= 200,
        choices: [
            { label: 'Patrocinar', fx: { money: -1500 }, mod: ['festival', 5], note: '+12 de confiança por 5 dias',
              news: 'Festival lota as ruas e anima a cidade' },
            { label: 'Não apoiar', fx: { happiness: -3 } }
        ]
    },
    {
        id: 'storm', icon: '⛈️', title: 'Previsão de temporal',
        text: 'A Defesa Civil prevê um temporal forte. Reforçar as estruturas custa caro, mas evita estragos.',
        when: g => g.state.buildings.length >= 8,
        choices: [
            { label: 'Reforçar estruturas', fx: { money: -1800 }, news: 'Cidade passa ilesa pelo temporal' },
            { label: 'Arriscar', note: '60% de chance de um edifício ser danificado', run: g => g.stormDamage() }
        ]
    },
    {
        id: 'heatwave', icon: '🥵', title: 'Onda de calor',
        text: 'Uma onda de calor vai aumentar o consumo de energia em 30% pelos próximos 5 dias.',
        when: g => ['Verão', 'Primavera'].includes(g.season().name) && g.state.population >= 150,
        always: ['heatwave', 5],
        choices: [
            { label: 'Comprar energia de fora', fx: { money: -1500 }, mod: ['importPower', 5], note: '+40 MW por 5 dias' },
            { label: 'Pedir racionamento', mod: ['rationing', 5], note: '+6 de insatisfação e consumo −20% por 5 dias' }
        ]
    },
    {
        id: 'greenDeal', icon: '🤝', title: 'Acordo verde',
        text: 'Um fundo internacional oferece $5.000 se a cidade se comprometer a nunca construir termelétricas.',
        when: g => !g.state.flags.greenDeal && g.count('coal') === 0 && g.state.day >= 10,
        choices: [
            { label: 'Assinar o acordo', fx: { money: 5000 }, note: 'Termelétricas ficam proibidas',
              run: g => { g.state.flags.greenDeal = true; }, news: 'Cidade assina acordo verde internacional' },
            { label: 'Recusar' }
        ]
    },
    {
        id: 'strike', icon: '✊', title: 'Greve na indústria',
        text: 'Os operários exigem um bônus. Sem acordo, as indústrias param por 3 dias.',
        when: g => g.count('factory') >= 2,
        choices: [
            { label: 'Pagar o bônus', fx: g => ({ money: -500 * g.count('factory'), happiness: 3 }) },
            { label: 'Negar', fx: { happiness: -6 }, mod: ['strike', 3], note: 'Indústrias param por 3 dias',
              news: 'Operários cruzam os braços e fábricas param' }
        ]
    },
    {
        id: 'flu', icon: '🤒', title: 'Surto de gripe',
        text: 'Casos de gripe estão aumentando e a cidade não tem hospital.',
        when: g => g.state.population >= 300 && g.count('hospital') === 0,
        choices: [
            { label: 'Vacinação em massa', fx: { money: -2000 }, news: 'Vacinação em massa contém surto de gripe' },
            { label: 'Esperar passar', mod: ['flu', 6], note: '+8 de insatisfação por 6 dias e 5% dos moradores vão embora',
              run: g => {
                  const leaving = Math.ceil(g.state.population * 0.05);
                  g.state.population -= leaving;
                  g.state.chronicle.left += leaving;
              },
              news: 'Surto de gripe se espalha e famílias deixam a cidade' }
        ]
    },
    {
        id: 'tourism', icon: '📸', title: 'Revista de turismo',
        text: 'Uma revista quer fazer uma reportagem sobre as áreas verdes da cidade.',
        when: g => g.count('park') >= 3 && g.state.pollution < 35,
        choices: [
            { label: 'Investir em divulgação', fx: { money: -1000, migrants: 120 }, mod: ['tourism', 6],
              note: 'Comércio +50% por 6 dias', news: 'Cidade vira destino verde e atrai visitantes' },
            { label: 'Dispensar' }
        ]
    },
    {
        id: 'reforest', icon: '🌱', title: 'ONG de reflorestamento',
        text: 'Uma ONG se oferece para plantar mata nativa em terrenos vazios, de graça.',
        when: g => g.emptyGrass().length >= 25,
        choices: [
            { label: 'Aceitar', fx: { pollution: -3, happiness: 3 }, note: '4 terrenos vazios viram mata',
              run: g => g.plantForests(4), news: 'Voluntários plantam mata nativa na cidade' },
            { label: 'Recusar' }
        ]
    },
    {
        id: 'techFair', icon: '🔬', title: 'Feira de ciências',
        text: 'Universidades propõem uma feira de inovação na cidade.',
        when: g => g.count('school') >= 1,
        choices: [
            { label: 'Sediar a feira', fx: { money: -1200, research: 5 }, news: 'Feira de ciências reúne milhares de estudantes' },
            { label: 'Recusar' }
        ]
    }
];
const DECISION_BY_ID = Object.fromEntries(DECISIONS.map(d => [d.id, d]));

// progress(game) devolve [valor atual, meta]. Só as 3 primeiras pendentes ficam visíveis.
const MISSIONS = [
    { id: 'factory', text: 'Construa uma indústria', reward: 2500,
      progress: g => [g.count('factory'), 1] },
    { id: 'school', text: 'Construa uma escola', reward: 2500,
      progress: g => [g.count('school'), 1] },
    { id: 'tech', text: 'Pesquise uma tecnologia', reward: 2000,
      progress: g => [g.state.techs.length, 1] },
    { id: 'decree', text: 'Assine um decreto', reward: 1500,
      progress: g => [g.state.decrees.length, 1] },
    { id: 'promise', text: 'Cumpra uma promessa', reward: 2500,
      progress: g => [g.state.chronicle.promisesKept, 1] },
    { id: 'pop400', text: 'Alcance 400 habitantes', reward: 3500,
      progress: g => [g.state.population, 400] },
    { id: 'parks', text: 'Cubra 70% das moradias com parques', reward: 3000, unit: '%',
      progress: g => [Math.floor(g.stats.coverage.park * 100), 70] },
    { id: 'level3', text: 'Leve um edifício ao nível 3', reward: 3000,
      progress: g => [g.state.buildings.reduce((max, b) => Math.max(max, b.level), 0), 3] },
    { id: 'jobs300', text: 'Tenha 300 trabalhadores empregados', reward: 4000,
      progress: g => [g.stats.employed, 300] },
    { id: 'clean100', text: 'Gere 100 MW de energia limpa', reward: 5000, unit: ' MW',
      progress: g => [Math.floor(g.stats.cleanEnergy), 100] },
    { id: 'services', text: 'Cubra 80% das moradias com escola e hospital', reward: 5000, unit: '%',
      progress: g => [Math.floor(Math.min(g.stats.coverage.school, g.stats.coverage.hospital) * 100), 80] },
    { id: 'recycle60', text: 'Recicle 60% do lixo com 600+ habitantes', reward: 4000, unit: '%',
      progress: g => [g.state.population >= 600 ? Math.floor(g.stats.recyclingRate) : 0, 60] },
    { id: 'techs4', text: 'Domine 4 tecnologias', reward: 4000,
      progress: g => [g.state.techs.length, 4] },
    { id: 'trust70', text: 'Alcance 70% de confiança com 800+ habitantes', reward: 6000, unit: '%',
      progress: g => [g.state.population >= 800 ? Math.floor(g.state.trust) : 0, 70] },
    { id: 'green1200', text: 'Chegue a 1.200 habitantes com poluição abaixo de 30%', reward: 10000,
      progress: g => [g.state.pollution < 30 ? g.state.population : 0, 1200] }
];

const ENDINGS = {
    victory:   { icon: '🏆', title: 'Mandato concluído!', msg: 'Você governou EcoCity pelos 100 dias do mandato.' },
    pollution: { icon: '☠️', title: 'Colapso ambiental', msg: 'A poluição ficou em nível crítico por dias seguidos e a cidade precisou ser evacuada.' },
    discontent: { icon: '😡', title: 'Revolta popular', msg: 'A insatisfação explodiu em protestos e os moradores tiraram você do cargo.' },
    trust:     { icon: '🗳️', title: 'Moção de desconfiança', msg: 'Ninguém mais acreditava na prefeitura e a Câmara aprovou sua saída.' },
    blackout:  { icon: '🔌', title: 'Apagão total', msg: 'A cidade passou dias sem energia suficiente e parou de funcionar.' },
    debt:      { icon: '💸', title: 'Falência', msg: 'A prefeitura ficou no vermelho por tempo demais e perdeu o crédito.' },
    exodus:    { icon: '🏚️', title: 'Cidade fantasma', msg: 'Quase todos os moradores foram embora. Não sobrou cidade para governar.' }
};

const CHARTS = {
    population: { label: 'População', color: '#5aa9e6', get: h => h.pop, fmt: v => fmt(v) },
    money:      { label: 'Caixa', color: '#ffd36b', get: h => h.money, fmt: v => money(v) },
    trust:      { label: 'Confiança', color: '#3ccf7e', get: h => h.tru ?? h.hap, fmt: v => `${fmt(v)}%`, min: 0, max: 100 },
    pollution:  { label: 'Poluição', color: '#ef5b5b', get: h => h.pol, fmt: v => `${fmt(v)}%`, min: 0, max: 100 }
};

const VIEWS = {
    normal:    { icon: '🗺️', name: 'Normal', legend: '' },
    happy:     { icon: '😊', name: 'Bairros', legend: 'Quanto cada casa (ou terreno vazio) valoriza os moradores. Verde é bom, vermelho é ruim.' },
    pollution: { icon: '💨', name: 'Poluição', legend: 'Poluição local. Evite casas nas áreas vermelhas.' },
    services:  { icon: '🏥', name: 'Serviços', legend: 'Quantos serviços (parque, escola, hospital, comércio) atendem cada quadra.' },
    flood:     { icon: '🌊', name: 'Enchente', legend: 'Risco de alagamento: vermelho é alto, laranja é médio, amarelo é baixo e azul está protegido por dique ou mata ciliar.' }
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
const dist = (a, b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const iconOf = b => { const icons = BUILDINGS[b.type].icons; return icons[Math.min(b.level, icons.length) - 1]; };

// Gerador pseudoaleatório com semente (o mesmo mapa para a mesma semente)
function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const cellHash = i => {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
};

// Terreno: g = grama, w = água, f = mata. O centro fica livre para a cidade inicial.
function generateTerrain(seed) {
    const { cols, rows } = CONFIG;
    const rnd = mulberry32(seed);
    const t = new Array(cols * rows).fill('g');
    const inside = (c, r) => c >= 0 && c < cols && r >= 0 && r < rows;
    const set = (c, r, v) => { if (inside(c, r)) t[r * cols + c] = v; };
    const get = (c, r) => t[r * cols + c];

    // Rio perto de uma das bordas, serpenteando
    if (rnd() < 0.5) {
        const left = rnd() < 0.5;
        const [lo, hi] = left ? [0, 3] : [cols - 4, cols - 1];
        let c = lo + Math.floor(rnd() * (hi - lo + 1));
        for (let r = 0; r < rows; r++) {
            set(c, r, 'w');
            if (rnd() < 0.4) {
                c = clamp(c + (rnd() < 0.5 ? -1 : 1), lo, hi);
                set(c, r, 'w');
            }
        }
    } else {
        const top = rnd() < 0.5;
        const [lo, hi] = top ? [0, 2] : [rows - 3, rows - 1];
        let r = lo + Math.floor(rnd() * (hi - lo + 1));
        for (let c = 0; c < cols; c++) {
            set(c, r, 'w');
            if (rnd() < 0.4) {
                r = clamp(r + (rnd() < 0.5 ? -1 : 1), lo, hi);
                set(c, r, 'w');
            }
        }
    }

    // Lagoa pequena longe do centro
    if (rnd() < 0.7) {
        for (let tries = 0; tries < 20; tries++) {
            const c = Math.floor(rnd() * (cols - 1));
            const r = Math.floor(rnd() * (rows - 1));
            if (c >= 4 && c <= 11 && r >= 2 && r <= 8) continue;
            set(c, r, 'w'); set(c + 1, r, 'w'); set(c, r + 1, 'w');
            if (rnd() < 0.5) set(c + 1, r + 1, 'w');
            break;
        }
    }

    // Manchas de mata
    const clusters = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < clusters; i++) {
        const cc = Math.floor(rnd() * cols);
        const cr = Math.floor(rnd() * rows);
        for (let r = cr - 2; r <= cr + 2; r++) {
            for (let c = cc - 2; c <= cc + 2; c++) {
                if (!inside(c, r) || get(c, r) !== 'g') continue;
                const d = Math.max(Math.abs(c - cc), Math.abs(r - cr));
                if (rnd() < [1, 0.7, 0.25][d]) set(c, r, 'f');
            }
        }
    }

    // Centro livre para a cidade inicial
    for (let r = 3; r <= 7; r++) {
        for (let c = 5; c <= 10; c++) set(c, r, 'g');
    }
    return t.join('');
}

function effectsText(fx) {
    const parts = [];
    if (fx.money) parts.push(fx.money > 0 ? `+${money(fx.money)}` : money(fx.money));
    // Ganho de humor vira confiança; perda vira insatisfação
    if (fx.happiness > 0) parts.push(`+${fmt(fx.happiness)} 🤝`);
    if (fx.happiness < 0) parts.push(`+${fmt(-fx.happiness)} 😠`);
    if (fx.pollution) parts.push(`${signed(fx.pollution)} 💨`);
    if (fx.migrants) parts.push(`+${fmt(fx.migrants)} 👥`);
    if (fx.research) parts.push(`+${fmt(fx.research)} 🔬`);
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
            resumeSpeed: 1,
            timer: null,
            tool: null,
            selectedId: null,
            demolishArmed: false,
            hoverCell: null,
            justBuilt: null,
            view: 'normal',
            chart: 'population',
            difficulty: 'normal',
            newsIndex: 0
        };
        this.loadPrefs();
        this.state = Game.initialState(this.ui.difficulty, 1);
        this.cells = [];
        this.stats = this.computeStats();

        this.buildMap();
        this.buildToolbar();
        this.buildViews();
        this.bindEvents();
        this.showStartScreen();
        setInterval(() => this.rotateNews(), 7000);
    }

    static initialState(difficulty = 'normal', seed = Math.floor(Math.random() * 1e9)) {
        const diff = CONFIG.difficulties[difficulty] || CONFIG.difficulties.normal;
        return {
            version: 3,
            difficulty,
            seed,
            terrain: generateTerrain(seed),
            initialForest: 0,
            day: 1,
            money: diff.money,
            population: CONFIG.startPopulation,
            trust: CONFIG.startTrust,
            discontent: CONFIG.startDiscontent,
            happiness: clamp(50 + CONFIG.startTrust - CONFIG.startDiscontent, 0, 100),
            pollution: CONFIG.startPollution,
            decrees: [],
            decreeCooldown: 0,
            promise: null,
            promiseCooldown: 0,
            flood: null,
            floodedUntil: 0,
            chronicle: { forestCut: 0, left: 0, promisesKept: 0, promisesBroken: 0, peakPop: CONFIG.startPopulation, choices: [] },
            migrants: 0,
            buildings: [],
            nextId: 1,
            tax: 'normal',
            awareness: 0,
            campaignCooldown: 0,
            research: 0,
            techs: [],
            modifiers: [],
            flags: {},
            loan: null,
            events: [],
            nextEventUid: 1,
            lastEventDay: 0,
            decision: null,
            lastDecisionDay: 0,
            recentDecisions: [],
            eventsResolved: 0,
            eventsFailed: 0,
            missionsDone: [],
            streaks: { pollution: 0, discontent: 0, trust: 0, blackout: 0, debt: 0 },
            history: [],
            news: [],
            lastBalance: 0
        };
    }

    /* ===== Ciclo de jogo ===== */

    newGame() {
        this.state = Game.initialState(this.ui.difficulty);
        // Cidade inicial: um bairro com comércio e uma usina
        this.addBuilding('house', 6, 5);
        this.addBuilding('house', 6, 6);
        this.addBuilding('shop', 7, 5);
        this.addBuilding('solar', 9, 4);
        this.state.initialForest = this.forestCount();
        this.clearSave();
        this.state.news = [];
        this.news('Novo prefeito toma posse e promete uma cidade verde');
        this.begin();
        this.recordHistory();
        this.toast('Bem-vindo, prefeito! A cidade precisa de empregos: que tal uma indústria? Use os mapas de calor (tecla <kbd>V</kbd>) para escolher bons lugares.', 'info', 8000);
    }

    continueGame() {
        const saved = this.loadSave();
        if (!saved) return this.newGame();
        this.state = saved;
        this.ui.difficulty = saved.difficulty;
        this.begin();
        this.toast(`Partida retomada no dia ${this.state.day}.`, 'info');
        if (this.state.decision) this.showDecision();
    }

    begin() {
        Object.assign(this.ui, {
            running: true, over: false, tool: null, selectedId: null, demolishArmed: false, justBuilt: null, newsIndex: 0
        });
        $('start-screen').classList.add('hidden');
        $('end-screen').classList.add('hidden');
        ['decision', 'decrees', 'promises'].forEach(id => $(id).classList.add('hidden'));
        this.ui.modal = null;
        $('toasts').innerHTML = '';
        this.cells.forEach(c => { delete c.dataset.key; });
        this.fitMap();
        this.refresh();
        this.renderNews(true);
        this.setSpeed(1);
    }

    setSpeed(speed) {
        if (!this.ui.running || this.ui.over) return;
        if (speed > 0 && this.state.decision) {
            this.showDecision();
            return;
        }
        if (speed > 0 && this.ui.modal) return;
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
        if (!this.ui.running || this.ui.over || this.state.decision) return;
        const s = this.state;
        const prevSeason = this.season();
        s.day++;

        // 1. Economia e inovação
        let st = this.computeStats();
        s.money += st.balance;
        s.lastBalance = st.balance;
        s.research += st.research;
        if (s.loan) {
            s.loan.daysLeft--;
            if (s.loan.daysLeft <= 0) {
                s.loan = null;
                this.toast('🏦 Empréstimo quitado!', 'success');
            }
        }

        // 2. Moradores chegando e saindo
        this.updatePopulation(st);
        st = this.stats = this.computeStats();

        // 3. Confiança, insatisfação e poluição caminham em direção às suas metas
        s.trust = clamp(s.trust + (st.trustTarget - s.trust) * CONFIG.trustRate, 0, 100);
        s.discontent = clamp(s.discontent + (st.discontentTarget - s.discontent) * CONFIG.discontentRate, 0, 100);
        this.syncHappiness();
        s.pollution = clamp(s.pollution + (st.pollutionTarget - s.pollution) * 0.15, 0, 100);
        s.chronicle.peakPop = Math.max(s.chronicle.peakPop, s.population);

        // 4. Efeitos temporários e prazos
        for (const m of s.modifiers) m.days--;
        const expired = s.modifiers.filter(m => m.days <= 0);
        s.modifiers = s.modifiers.filter(m => m.days > 0);
        expired.forEach(m => this.toast(`${MODIFIERS[m.id].icon} ${MODIFIERS[m.id].name} terminou.`, 'info', 2500));
        if (s.campaignCooldown > 0) s.campaignCooldown--;
        if (s.decreeCooldown > 0) s.decreeCooldown--;
        if (s.promiseCooldown > 0) s.promiseCooldown--;
        this.updatePromise();

        // 5. Estação do ano
        const season = this.season();
        if (season !== prevSeason) {
            this.toast(`${season.icon} <strong>Chegou ${season.the} ${season.name.toLowerCase()}</strong>: ${season.note}.`, 'info', 6000);
            this.news(`${season.icon} Começa ${season.the} ${season.name.toLowerCase()}: ${season.note}`);
        }

        // 6. Eventos e dilemas
        this.updateEvents();
        this.maybeSpawnEvent();
        if (s.day % 7 === 0) this.weeklyNews();

        // 7. A grande enchente: rumor, previsão, alerta e o dia da cheia
        const reported = this.updateFlood();

        this.stats = this.computeStats();
        this.recordHistory();
        if (this.checkGameOver()) return;

        if (!reported) this.maybeSpawnDecision();
        this.refresh();
    }

    // Bem-estar geral (usado para atrair moradores e na nota): confiança menos insatisfação
    syncHappiness() {
        const s = this.state;
        s.happiness = clamp(50 + s.trust - s.discontent, 0, 100);
    }

    /* ===== Enchente ===== */

    updateFlood() {
        const s = this.state;
        const f = CONFIG.flood;
        if (s.day === f.rumor) {
            this.news('🌧️ Meteorologistas preveem chuvas muito acima da média para o fim do mandato');
            this.toast('🌧️ <strong>Rumores de chuva forte</strong> no fim do mandato. Veja o risco no mapa de calor 🌊.', 'info', 6000);
        }
        if (s.day === f.forecast) {
            s.flags.floodKnown = true;
            this.news(`🌊 Defesa Civil confirma: enchente histórica deve atingir a cidade no dia ${f.day}`);
            this.showReport('🌊', 'Enchente prevista',
                `A Defesa Civil confirmou: uma enchente histórica deve atingir a cidade no dia ${f.day}. ` +
                'Construções na beira da água correm risco. Diques foram liberados; mata ciliar e a pesquisa de drenagem também ajudam. ' +
                'Use o mapa de calor 🌊 para ver as áreas em perigo.');
            return true;
        }
        if (s.day === f.warning) {
            this.news(`⚠️ Faltam ${f.day - f.warning} dias para a enchente; moradores da beira do rio estão apreensivos`);
            this.toast(`⚠️ <strong>Enchente em ${f.day - f.warning} dias!</strong> ${fmt(this.floodProtection() * 100)}% das casas em risco estão protegidas.`, 'danger', 7000);
        }
        if (s.day === f.day) {
            this.runFlood();
            return true;
        }
        return false;
    }

    // 0 = sem risco, 1 = baixo (3 quadras da água), 2 = médio (2 quadras), 3 = alto (colado na água)
    floodRisk(pos) {
        if (this.terrainAt(pos.col, pos.row) === 'w') return 0;
        let near = 4;
        for (let dr = -3; dr <= 3; dr++) {
            for (let dc = -3; dc <= 3; dc++) {
                if (this.terrainAt(pos.col + dc, pos.row + dr) === 'w') near = Math.min(near, Math.max(Math.abs(dc), Math.abs(dr)));
            }
        }
        return near <= 3 ? 4 - near : 0;
    }

    // Protegido por dique próximo ou por mata ciliar (mata na margem) a até 2 quadras
    isFloodProtected(pos) {
        const dike = this.state.buildings.some(b => b.type === 'dike' && dist(b, pos) <= BUILDINGS.dike.protect);
        if (dike) return true;
        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                const c = pos.col + dc;
                const r = pos.row + dr;
                if (this.terrainAt(c, r) === 'f' && this.nearTerrain({ col: c, row: r }, 'w')) return true;
            }
        }
        return false;
    }

    // Fração das casas em área de risco que estão protegidas
    floodProtection() {
        const houses = this.state.buildings.filter(b => b.type === 'house' && this.floodRisk(b) > 0);
        if (!houses.length) return 1;
        return houses.filter(h => this.isFloodProtected(h)).length / houses.length;
    }

    runFlood() {
        const s = this.state;
        const f = CONFIG.flood;
        const mult = (s.techs.includes('drainage') ? 0.5 : 1) * (this.hasDecree('riparian') ? 0.6 : 1);
        let destroyed = 0;
        let damaged = 0;
        let saved = 0;
        for (const b of [...s.buildings]) {
            if (b.type === 'dike') continue;
            const risk = this.floodRisk(b);
            if (!risk) continue;
            if (this.isFloodProtected(b)) {
                saved++;
                continue;
            }
            const chance = f.risk[risk] * mult;
            if (Math.random() >= chance) {
                saved++;
                continue;
            }
            if (b.level > 1) {
                b.level--;
                damaged++;
            } else {
                s.buildings = s.buildings.filter(x => x !== b);
                destroyed++;
            }
        }
        if (this.ui.selectedId && !this.selected()) this.ui.selectedId = null;

        // Quem perdeu a casa vai para a fila por moradia
        const st = this.computeStats();
        const displaced = Math.max(0, s.population - st.housing);
        s.population -= displaced;
        s.migrants = Math.min(CONFIG.maxMigrantQueue, s.migrants + displaced);
        s.floodedUntil = s.day + 4;

        const losses = destroyed + damaged * 0.5;
        if (losses <= 1) {
            this.applyEffects({ happiness: 10 });
        } else {
            s.discontent = clamp(s.discontent + Math.min(30, destroyed * 3 + damaged * 1.5), 0, 100);
            s.trust = clamp(s.trust - Math.min(15, losses * 1.5), 0, 100);
            this.syncHappiness();
        }
        s.flood = { destroyed, damaged, saved, displaced };

        const summary = destroyed + damaged === 0
            ? `A água subiu, mas a cidade estava preparada: nenhum edifício foi atingido${saved ? ` e ${plural(saved, 'construção ficou protegida', 'construções ficaram protegidas')}` : ''}.`
            : `${plural(destroyed, 'edifício destruído', 'edifícios destruídos')} e ${plural(damaged, 'danificado', 'danificados')}. ` +
              `${plural(saved, 'construção resistiu', 'construções resistiram')}.` +
              (displaced ? ` ${plural(displaced, 'morador ficou', 'moradores ficaram')} sem casa e ${displaced === 1 ? 'entrou' : 'entraram'} na fila por moradia.` : '');
        this.news(destroyed + damaged === 0 ? '🌊 Enchente histórica passa e cidade sai intacta' : `🌊 Enchente atinge a cidade: ${destroyed} edifícios destruídos`);
        this.showReport('🌊', 'A enchente chegou', summary);
    }

    // Relatório que pausa o jogo e só tem a opção de continuar
    showReport(icon, title, text) {
        const s = this.state;
        s.decision = { id: 'report', icon, title, text };
        this.ui.resumeSpeed = this.ui.speed || this.ui.lastSpeed;
        this.setSpeed(0);
        this.showDecision();
    }

    /* ===== Decretos ===== */

    hasDecree(id) {
        return this.state.decrees.includes(id);
    }

    pathCount(path) {
        return this.state.decrees.filter(id => DECREE_BY_ID[id].path === path).length;
    }

    decreeStatus(d) {
        const s = this.state;
        if (s.decrees.includes(d.id)) return { state: 'signed', text: 'Assinado' };
        const rival = DECREES.find(o => o.pair === d.pair && o.id !== d.id && s.decrees.includes(o.id));
        if (rival) return { state: 'blocked', text: `Bloqueado por “${rival.name}”` };
        if (d.requires && this.pathCount(d.path) < d.requires) {
            return { state: 'locked', text: `Exige ${d.requires} decretos de ${PATHS[d.path].split(' ').slice(1).join(' ')}` };
        }
        if (s.decreeCooldown > 0) return { state: 'cooldown', text: `Próximo decreto em ${plural(s.decreeCooldown, 'dia', 'dias')}` };
        return { state: 'available', text: 'Disponível' };
    }

    signDecree(id) {
        const s = this.state;
        const d = DECREE_BY_ID[id];
        if (!this.ui.running || !d || this.decreeStatus(d).state !== 'available') return;
        s.decrees.push(id);
        s.decreeCooldown = CONFIG.decreeCooldown;
        if (d.impulse) this.applyEffects(d.impulse);
        this.toast(`📜 Decreto assinado: <strong>${d.icon} ${d.name}</strong>.`, 'success', 4000);
        this.news(`📜 Prefeito assina decreto: ${d.name.toLowerCase()}`);
        this.refresh();
        this.renderDecrees();
    }

    /* ===== Promessas ===== */

    promiseOptions() {
        const valid = PROMISES.filter(p => p.valid(this));
        const out = [];
        while (out.length < 3 && valid.length) {
            out.push(valid.splice(Math.floor(Math.random() * valid.length), 1)[0]);
        }
        return out.map(p => ({ id: p.id, ...(p.make ? p.make(this) : {}) }));
    }

    openPromises() {
        const s = this.state;
        if (!this.ui.running || s.decision) return;
        if (s.promise) {
            this.toast('Você já tem uma promessa em andamento.', 'warn', 2500);
            return;
        }
        if (s.promiseCooldown > 0) {
            this.toast(`Os moradores esperam ${plural(s.promiseCooldown, 'dia', 'dias')} antes de ouvir outra promessa.`, 'warn', 3000);
            return;
        }
        this.ui.promiseOptions = this.promiseOptions();
        if (!this.ui.promiseOptions.length) {
            this.toast('Não há nada urgente para prometer agora: a cidade está em dia.', 'info', 3000);
            return;
        }
        this.openModal('promises');
    }

    makePromise(index) {
        const s = this.state;
        const option = this.ui.promiseOptions?.[index];
        if (!this.ui.running || s.promise || s.promiseCooldown > 0 || !option) return;
        const p = PROMISE_BY_ID[option.id];
        s.promise = { ...option, daysLeft: p.days };
        this.applyEffects({ happiness: CONFIG.promise.make });
        this.toast(`🤝 Promessa feita: <strong>${p.text(s.promise)}</strong> em ${p.days} dias.`, 'info', 4000);
        this.news(`🤝 Prefeito promete: ${p.text(s.promise).toLowerCase()} em ${p.days} dias`);
        this.closeModal('promises');
        this.refresh();
    }

    updatePromise() {
        const s = this.state;
        if (!s.promise) return;
        const p = PROMISE_BY_ID[s.promise.id];
        const c = CONFIG.promise;
        if (p.done(this, s.promise)) {
            s.trust = clamp(s.trust + c.kept.trust, 0, 100);
            s.discontent = clamp(s.discontent + c.kept.discontent, 0, 100);
            s.chronicle.promisesKept++;
            this.toast(`🤝 <strong>Promessa cumprida:</strong> ${p.text(s.promise)}! +${c.kept.trust} de confiança.`, 'success', 5000);
            this.news(`✅ Prefeito cumpre a promessa: ${p.text(s.promise).toLowerCase()}`);
        } else if (--s.promise.daysLeft <= 0) {
            s.trust = clamp(s.trust + c.broken.trust, 0, 100);
            s.discontent = clamp(s.discontent + c.broken.discontent, 0, 100);
            s.chronicle.promisesBroken++;
            this.toast(`💔 <strong>Promessa quebrada:</strong> ${p.text(s.promise)}. ${signed(c.broken.trust)} de confiança.`, 'danger', 5000);
            this.news(`💔 Promessa não cumprida: ${p.text(s.promise).toLowerCase()}`);
        } else {
            return;
        }
        s.promise = null;
        s.promiseCooldown = CONFIG.promiseCooldown;
        this.syncHappiness();
    }

    /* ===== Janelas que pausam o jogo ===== */

    openModal(id) {
        if (!this.ui.running || this.state.decision) return;
        this.ui.modalResume = this.ui.speed;
        this.setSpeed(0);
        this.ui.modal = id;
        if (id === 'decrees') this.renderDecrees();
        if (id === 'promises') this.renderPromiseChoices();
        $(id).classList.remove('hidden');
    }

    closeModal(id) {
        if (this.ui.modal !== id) return;
        this.ui.modal = null;
        $(id).classList.add('hidden');
        if (this.ui.modalResume) this.setSpeed(this.ui.modalResume);
    }

    season(day = this.state.day) {
        return SEASONS[Math.floor((day - 1) / CONFIG.seasonLength) % SEASONS.length];
    }

    /* ===== Simulação ===== */

    computeStats() {
        const s = this.state;
        const season = this.season();
        const has = id => s.techs.includes(id);
        const mods = s.modifiers.map(m => MODIFIERS[m.id]);
        const modMul = key => mods.reduce((v, m) => v * (m[key] ?? 1), 1);
        const modSum = key => mods.reduce((v, m) => v + (m[key] || 0), 0);
        const diff = CONFIG.difficulties[s.difficulty] || CONFIG.difficulties.normal;
        const dec = id => s.decrees.includes(id);
        const upkeepMult = diff.upkeep * (dec('austerity') ? 0.75 : 1);

        const st = {
            housing: 0, jobs: 0, energyProd: 0, energyCons: 0, cleanEnergy: 0, recycleCap: 0, upkeep: 0,
            industryPollution: 0, greenReduction: 0, research: 0, output: {}, polluters: 0
        };
        const houses = [];
        const shops = [];
        const factories = [];

        for (const b of s.buildings) {
            const d = BUILDINGS[b.type];
            const m = levelMult(b.level);
            st.upkeep += d.upkeep * m * upkeepMult;
            if (d.pollution > 0) st.polluters++;
            st.jobs += (d.jobs || 0) * m;
            if (d.housing) {
                const cap = d.housing * m;
                st.housing += cap;
                houses.push({ b, cap });
            }
            if (d.energyOut) {
                let out = d.energyOut * m;
                if (d.source === 'solar') out *= season.solar * (has('solarPlus') ? 1.4 : 1);
                if (d.source === 'wind') out *= season.wind * (this.nearTerrain(b, 'w') ? 1.5 : 1);
                st.energyProd += out;
                if (d.source) st.cleanEnergy += out;
                st.output[b.id] = { energy: out };
            }
            if (d.energy) st.energyCons += d.energy * m * (b.type === 'house' && has('efficientHomes') ? 0.6 : 1);
            if (d.recycleCapacity) st.recycleCap += d.recycleCapacity * m * (has('recyclePlus') ? 1.5 : 1);
            if (d.pollution > 0) st.industryPollution += d.pollution * m * (has('filters') ? 0.6 : 1) * (dec('greenTax') ? 0.8 : 1);
            if (d.pollution < 0) st.greenReduction += -d.pollution * m;
            if (d.research) st.research += d.research * m;
            if (d.commerce) shops.push(b);
            if (d.production) factories.push(b);
        }

        st.housing = Math.floor(st.housing);
        st.jobs = Math.floor(st.jobs);
        st.energyCons *= season.demand * (has('smartGrid') ? 0.85 : 1) * modMul('demand');
        st.energyProd += modSum('energy');

        // Trabalho
        const pop = s.population;
        st.workforce = Math.floor(pop * CONFIG.workforceRatio);
        st.employed = Math.min(st.workforce, st.jobs);
        st.unemployed = st.workforce - st.employed;
        st.unemploymentRate = st.workforce > 0 ? st.unemployed / st.workforce : 0;
        st.openJobs = st.jobs - st.employed;
        st.staffing = st.jobs > 0 ? st.employed / st.jobs : 1;

        // Energia
        st.energyOk = st.energyProd >= st.energyCons;
        st.energyEfficiency = st.energyCons > 0 ? Math.min(1, st.energyProd / st.energyCons) : 1;
        st.energyShortage = 1 - st.energyEfficiency;
        st.severeBlackout = st.energyShortage >= CONFIG.severeShortage;

        // Bairros: média da valorização das casas, ponderada pela capacidade
        let scoreSum = 0;
        let capSum = 0;
        const cov = { park: 0, school: 0, hospital: 0 };
        for (const { b, cap } of houses) {
            const hs = this.houseScore(b);
            scoreSum += hs.total * cap;
            capSum += cap;
            for (const k in cov) if (hs.found[k]) cov[k] += cap;
        }
        st.neighborhood = capSum ? clamp(scoreSum / capSum, -15, 20) : 0;
        st.coverage = {
            park: capSum ? cov.park / capSum : 0,
            school: capSum ? cov.school / capSum : 0,
            hospital: capSum ? cov.hospital / capSum : 0
        };

        // Comércio e indústria dependem de trabalhadores, energia e decretos
        const occupancy = st.housing ? Math.min(1, pop / st.housing) : 0;
        const commerceMult = (has('creative') ? 1.5 : 1) * modMul('commerce')
            * (dec('longShifts') ? 1.3 : 1) * (dec('cars') ? 1.25 : 1) * (dec('rodizio') ? 0.9 : 1);
        const productionMult = modMul('production')
            * (dec('longShifts') ? 1.3 : 1) * (dec('cooperatives') ? 0.9 : 1) * (dec('greenTax') ? 0.85 : 1);
        st.commerce = 0;
        for (const shop of shops) {
            const r = this.radiusOf(shop) + 1;
            const nearby = houses.reduce((sum, h) => sum + (dist(h.b, shop) <= r ? h.cap : 0), 0);
            const customers = nearby * occupancy;
            const revenue = BUILDINGS.shop.commerce * levelMult(shop.level)
                * Math.min(1, customers / CONFIG.shopCustomers)
                * st.staffing * st.energyEfficiency * commerceMult;
            st.commerce += revenue;
            st.output[shop.id] = { revenue, customers };
        }
        st.production = 0;
        for (const f of factories) {
            const revenue = BUILDINGS.factory.production * levelMult(f.level)
                * st.staffing * st.energyEfficiency * productionMult;
            st.production += revenue;
            st.output[f.id] = { revenue };
        }

        // Reciclagem e poluição
        st.recyclingRate = pop > 0 ? clamp(st.recycleCap / pop * 100 + s.awareness, 0, 100) : 0;
        st.forest = this.forestCount();
        st.traffic = pop / 150 * (has('buses') ? 0.5 : 1) * (dec('cars') ? 1.5 : 1) * (dec('rodizio') ? 0.6 : 1);
        st.waste = (pop / 100) * (1 - st.recyclingRate / 100 * 0.8);
        st.forestAbsorb = st.forest * CONFIG.forestAbsorb * (dec('riparian') ? 1.5 : 1);
        st.pollutionTarget = clamp(
            3 + st.industryPollution + st.traffic + st.waste + (dec('fastLicense') ? 2 : 0)
            - st.greenReduction - st.forestAbsorb - (has('greenRoofs') ? 3 : 0),
            0, 100);

        // Confiança (o que a prefeitura faz de bom) e insatisfação (o que incomoda)
        const tax = CONFIG.taxes[s.tax];
        const mood = s.modifiers.map(m => MODIFIERS[m.id]).filter(m => m.happiness);
        const trust = [
            ['Base', 30],
            ['Bairros', Math.max(0, st.neighborhood)],
            ['Impostos baixos', Math.max(0, tax.happiness)],
            ['Telhados verdes', has('greenRoofs') ? 4 : 0],
            ['Cooperativas', dec('cooperatives') ? 3 : 0],
            ['Incentivo ao carro', dec('cars') ? 3 : 0],
            ...mood.filter(m => m.happiness > 0).map(m => [m.name, m.happiness])
        ];
        const discontent = [
            ['Base', 30],
            ['Poluição', s.pollution * 0.35],
            ['Desemprego', 20 * st.unemploymentRate * (dec('cooperatives') ? 0.5 : 1)],
            ['Falta de energia', Math.min(25, st.energyShortage * 100)],
            ['Impostos altos', Math.max(0, -tax.happiness)],
            ['Fila por moradia', s.migrants > 0 ? Math.min(10, s.migrants / Math.max(pop, 1) * 30) : 0],
            ['Bairros ruins', Math.max(0, -st.neighborhood)],
            ['Jornada estendida', dec('longShifts') ? 4 : 0],
            ['Rodízio de veículos', dec('rodizio') ? 4 : 0],
            ['Corte de serviços', dec('austerity') ? 5 : 0],
            ...mood.filter(m => m.happiness < 0).map(m => [m.name, -m.happiness])
        ];
        st.trustFactors = trust.filter(([, v]) => v >= 0.5);
        st.discontentFactors = discontent.filter(([, v]) => v >= 0.5);
        st.trustTarget = clamp(trust.reduce((sum, [, v]) => sum + v, 0), 0, 100);
        st.discontentTarget = clamp(discontent.reduce((sum, [, v]) => sum + v, 0), 0, 100);

        // Economia
        st.residentIncome = pop * CONFIG.incomePerResident * tax.mult * diff.income;
        st.workerIncome = st.employed * CONFIG.incomePerWorker * st.energyEfficiency * tax.mult * diff.income;
        st.greenTax = dec('greenTax') ? st.polluters * 30 : 0;
        st.loanPayment = s.loan ? s.loan.payment : 0;
        st.balance = Math.round(st.residentIncome + st.workerIncome + st.commerce + st.production + st.greenTax
            - st.upkeep - st.loanPayment);

        return st;
    }

    radiusOf(b) {
        const n = NEIGHBOR[b.type];
        if (!n) return 0;
        return n.radius + (n.nuisance ? 0 : b.level - 1);
    }

    terrainAt(col, row) {
        if (col < 0 || row < 0 || col >= CONFIG.cols || row >= CONFIG.rows) return null;
        return this.state.terrain[row * CONFIG.cols + col];
    }

    setTerrain(col, row, value) {
        const i = row * CONFIG.cols + col;
        const t = this.state.terrain;
        this.state.terrain = t.slice(0, i) + value + t.slice(i + 1);
    }

    nearTerrain(pos, kind) {
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if ((dr || dc) && this.terrainAt(pos.col + dc, pos.row + dr) === kind) return true;
            }
        }
        return false;
    }

    forestCount() {
        let n = 0;
        for (const ch of this.state.terrain) if (ch === 'f') n++;
        return n;
    }

    emptyGrass() {
        const out = [];
        for (let row = 0; row < CONFIG.rows; row++) {
            for (let col = 0; col < CONFIG.cols; col++) {
                if (this.terrainAt(col, row) === 'g' && !this.buildingAt(col, row)) out.push({ col, row });
            }
        }
        return out;
    }

    // Valorização de uma casa (ou de um terreno, para planejar) pela vizinhança
    houseScore(pos) {
        const found = {};
        for (const o of this.state.buildings) {
            if (o.col === pos.col && o.row === pos.row) continue;
            const n = NEIGHBOR[o.type];
            if (!n || dist(o, pos) > this.radiusOf(o)) continue;
            found[o.type] = n.nuisance ? (found[o.type] || 0) + 1 : 1;
        }
        const items = Object.entries(found).map(([type, count]) => {
            const n = NEIGHBOR[type];
            return [`${n.icon} ${n.label}${count > 1 ? ` ×${count}` : ''}`, n.value * count];
        });
        if (this.nearTerrain(pos, 'w')) items.push(['🌊 ' + NATURE.water[0], NATURE.water[1]]);
        if (this.nearTerrain(pos, 'f')) items.push(['🌲 ' + NATURE.forest[0], NATURE.forest[1]]);
        const total = clamp(items.reduce((sum, [, v]) => sum + v, 0), -20, 24);
        return { total, items, found };
    }

    updatePopulation(st) {
        const s = this.state;

        // Cidades felizes, com vagas e bons bairros atraem gente nova (que entra numa fila por moradia)
        if (s.happiness >= 45) {
            const attract = (s.happiness - 40) / 60 + (st.openJobs > 0 ? 0.3 : 0) + Math.max(0, st.neighborhood) / 40;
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
            s.chronicle.left += leaving;
            if (s.day % 3 === 0) this.toast(`😞 ${plural(leaving, 'morador deixou', 'moradores deixaram')} a cidade por insatisfação.`, 'warn');
        }

        // Ninguém mora sem casa (ex.: depois de uma demolição)
        s.population = clamp(s.population, 0, st.housing);
    }

    addModifier(id, days) {
        const s = this.state;
        const existing = s.modifiers.find(m => m.id === id);
        if (existing) existing.days = Math.max(existing.days, days);
        else s.modifiers.push({ id, days });
    }

    updateEvents() {
        for (const e of [...this.state.events]) {
            e.daysLeft--;
            if (e.daysLeft <= 0) this.resolveEvent(e, false, 'o prazo acabou');
        }
    }

    maybeSpawnEvent() {
        const s = this.state;
        const rate = CONFIG.difficulties[s.difficulty].eventRate;
        if (s.day < 6 || s.events.length >= 2 || s.day - s.lastEventDay < 4) return;
        if (Math.random() > 0.2 * rate) return;

        const pool = EVENT_TEMPLATES.filter(t => !s.events.some(e => e.templateId === t.id) && t.when(this));
        if (!pool.length) return;

        const t = pick(pool);
        s.events.push({ uid: s.nextEventUid++, templateId: t.id, progress: 0, daysLeft: t.days });
        s.lastEventDay = s.day;
        this.toast(`<strong>${t.icon} ${t.title}</strong><br>${t.description}`, 'warn', 6000);
    }

    maybeSpawnDecision() {
        const s = this.state;
        const rate = CONFIG.difficulties[s.difficulty].eventRate;
        if (s.day < 8 || s.decision || s.day - s.lastDecisionDay < 6) return;
        if (Math.random() > 0.15 * rate) return;

        const pool = DECISIONS.filter(d => !s.recentDecisions.includes(d.id) && d.when(this));
        if (!pool.length) return;

        const d = pick(pool);
        s.decision = { id: d.id };
        s.lastDecisionDay = s.day;
        if (d.always) this.addModifier(...d.always);
        this.ui.resumeSpeed = this.ui.speed || this.ui.lastSpeed;
        this.setSpeed(0);
        this.showDecision();
    }

    decisionFx(choice) {
        return typeof choice.fx === 'function' ? choice.fx(this) : (choice.fx || {});
    }

    // Dilema atual (ou relatório, que só tem "continuar")
    currentDecision() {
        const pending = this.state.decision;
        if (!pending) return null;
        if (pending.id === 'report') {
            return { id: 'report', icon: pending.icon, title: pending.title, text: pending.text, choices: [{ label: 'Continuar' }] };
        }
        return DECISION_BY_ID[pending.id];
    }

    chooseDecision(index) {
        const s = this.state;
        if (!s.decision) return;
        const d = this.currentDecision();
        if (d.id === 'report') {
            if (index !== 0) return;
            s.decision = null;
            $('decision').classList.add('hidden');
            this.refresh();
            this.setSpeed(this.ui.resumeSpeed || 1);
            return;
        }
        const choice = d.choices[index];
        if (!choice) return;
        const fx = this.decisionFx(choice);
        if (fx.money < 0 && s.money < -fx.money) {
            this.toast('Dinheiro insuficiente para essa escolha.', 'danger', 2500);
            return;
        }
        this.applyEffects(fx);
        if (choice.mod) this.addModifier(...choice.mod);
        if (choice.run) choice.run(this);
        if (choice.news) this.news(choice.news);
        s.decision = null;
        s.chronicle.choices.push(`${d.id}:${index}`);
        s.recentDecisions = [...s.recentDecisions, d.id].slice(-4);
        $('decision').classList.add('hidden');
        this.toast(`${d.icon} <strong>${d.title}</strong>: ${choice.label.toLowerCase()}.`, 'info', 3000);
        this.refresh();
        this.setSpeed(this.ui.resumeSpeed || 1);
    }

    stormDamage() {
        const s = this.state;
        if (Math.random() < 0.4 || !s.buildings.length) {
            this.toast('⛈️ O temporal passou sem estragos. Sorte!', 'success');
            this.news('Temporal passa e cidade escapa sem estragos');
            return;
        }
        const b = pick(s.buildings);
        const d = BUILDINGS[b.type];
        if (b.level > 1) {
            b.level--;
            this.toast(`⛈️ O temporal danificou ${d.name.toLowerCase()}: voltou ao nível ${b.level}.`, 'danger', 5000);
        } else {
            s.buildings = s.buildings.filter(x => x !== b);
            this.toast(`⛈️ O temporal destruiu um edifício: ${d.icons[0]} ${d.name}.`, 'danger', 5000);
        }
        this.news(`Temporal causa estragos: ${d.name.toLowerCase()} atingido`);
    }

    clearRandomForests(n) {
        const forests = [];
        for (let row = 0; row < CONFIG.rows; row++) {
            for (let col = 0; col < CONFIG.cols; col++) {
                if (this.terrainAt(col, row) === 'f') forests.push({ col, row });
            }
        }
        for (let i = 0; i < n && forests.length; i++) {
            const [f] = forests.splice(Math.floor(Math.random() * forests.length), 1);
            this.setTerrain(f.col, f.row, 'g');
            this.state.chronicle.forestCut++;
        }
    }

    plantForests(n) {
        const empty = this.emptyGrass();
        for (let i = 0; i < n && empty.length; i++) {
            const [c] = empty.splice(Math.floor(Math.random() * empty.length), 1);
            this.setTerrain(c.col, c.row, 'f');
        }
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
        // Boas notícias aumentam a confiança; más notícias, a insatisfação
        if (fx.happiness > 0) s.trust = clamp(s.trust + fx.happiness, 0, 100);
        if (fx.happiness < 0) s.discontent = clamp(s.discontent - fx.happiness, 0, 100);
        if (fx.happiness) this.syncHappiness();
        if (fx.pollution) s.pollution = clamp(s.pollution + fx.pollution, 0, 100);
        if (fx.migrants) s.migrants = Math.min(CONFIG.maxMigrantQueue, s.migrants + fx.migrants);
        if (fx.research) s.research += fx.research;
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

    checkUnlocks() {
        const s = this.state;
        for (const type of BUILD_ORDER) {
            const d = BUILDINGS[type];
            const key = `unlock_${type}`;
            if (d.minPop && !s.flags[key] && s.population >= d.minPop) {
                s.flags[key] = true;
                this.toast(`🔓 <strong>${d.icons[0]} ${d.name}</strong> liberado!`, 'success', 4000);
            }
        }
    }

    lockReason(type) {
        const s = this.state;
        const d = BUILDINGS[type];
        if (d.tech && !s.techs.includes(d.tech)) return `Pesquise “${TECH_BY_ID[d.tech].name}”`;
        if (d.minPop && !s.flags[`unlock_${type}`]) return `Liberado com ${fmt(d.minPop)} habitantes`;
        if (type === 'coal' && s.flags.greenDeal) return 'Proibida pelo acordo verde';
        if (d.flag && !s.flags[d.flag]) return 'Liberado quando a enchente for confirmada';
        return null;
    }

    // Motivo para não construir neste lugar (ou null se pode)
    placeBlock(type, col, row) {
        if (this.buildingAt(col, row)) return 'Esse espaço já está ocupado.';
        if (this.terrainAt(col, row) === 'w') return 'Não dá para construir na água.';
        const nearWater = this.nearTerrain({ col, row }, 'w');
        if (BUILDINGS[type].needsWater && !nearWater) return 'O dique precisa ficar na margem da água.';
        if (this.hasDecree('riparian') && nearWater && type !== 'dike') return 'A mata ciliar protegida proíbe construir na margem.';
        return null;
    }

    checkGameOver() {
        const s = this.state;
        const st = this.stats;
        const g = CONFIG.graceDays;
        const k = s.streaks;

        k.pollution = s.pollution >= CONFIG.limits.pollution ? k.pollution + 1 : 0;
        k.discontent = s.discontent >= CONFIG.limits.discontent ? (k.discontent || 0) + 1 : 0;
        k.trust = s.trust <= CONFIG.limits.trust ? (k.trust || 0) + 1 : 0;
        k.blackout = st.severeBlackout ? k.blackout + 1 : 0;
        k.debt = s.money < 0 ? k.debt + 1 : 0;

        if (k.pollution >= g.pollution) return this.endGame('pollution');
        if (k.discontent >= g.discontent) return this.endGame('discontent');
        if (k.trust >= g.trust) return this.endGame('trust');
        if (k.blackout >= g.blackout) return this.endGame('blackout');
        if (k.debt >= g.debt) return this.endGame('debt');
        if (s.population < CONFIG.minPopulation) return this.endGame('exodus');
        if (s.day >= CONFIG.maxDays) return this.endGame('victory');

        // Avisos no primeiro dia de cada crise
        if (k.blackout === 1) this.toast('⚡ <strong>Apagões graves!</strong> Construa usinas antes que a cidade pare.', 'danger', 6000);
        if (k.debt === 1) this.toast('💸 <strong>Orçamento negativo!</strong> Aumente os impostos, pegue um empréstimo ou demola construções caras.', 'danger', 6000);
        if (k.pollution === 1) this.toast('☠️ <strong>Poluição crítica!</strong> Construa parques e centros de reciclagem já.', 'danger', 6000);
        if (k.discontent === 1) this.toast('😡 <strong>Moradores à beira da revolta!</strong> Reduza a insatisfação já.', 'danger', 6000);
        if (k.trust === 1) this.toast('🗳️ <strong>A Câmara discute sua saída!</strong> Recupere a confiança: cumpra promessas e resolva pedidos.', 'danger', 6000);
        return false;
    }

    computeScore() {
        const s = this.state;
        const st = this.stats;
        const cov = st.coverage;
        // Preservar o ambiente de uma vila parada é fácil: esses itens pesam conforme o tamanho da cidade
        const size = Math.min(1, s.population / CONFIG.fullCity);
        const parts = [
            { label: '🌿 Meio ambiente', value: (100 - s.pollution) * size, weight: 0.2 },
            { label: '🤝 Bem-estar', value: s.happiness, weight: 0.2 },
            { label: '👥 População', value: Math.min(100, s.population / 18), weight: 0.2 },
            { label: '💼 Emprego', value: st.workforce ? st.employed / st.workforce * 100 : 0, weight: 0.1 },
            { label: '♻️ Reciclagem', value: st.recyclingRate * size, weight: 0.1 },
            { label: '🏥 Serviços', value: (cov.park + cov.school + cov.hospital) / 3 * 100, weight: 0.1 },
            { label: '🌲 Natureza preservada', value: (s.initialForest ? Math.min(100, st.forest / s.initialForest * 100) : 100) * size, weight: 0.1 }
        ];
        let score = parts.reduce((sum, p) => sum + p.value * p.weight, 0);
        score += Math.min(5, s.eventsResolved);
        score += s.missionsDone.length / MISSIONS.length * 5;
        // Promessas: cumprir vale pontos, quebrar tira
        score += Math.min(4, s.chronicle.promisesKept * 1.5) - s.chronicle.promisesBroken * 2;
        score *= CONFIG.difficulties[s.difficulty].score;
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
        this.state.decision = null;
        this.ui.modal = null;
        ['decision', 'decrees', 'promises'].forEach(id => $(id).classList.add('hidden'));
        this.clearSave();
        this.refresh();
        this.renderSpeed();

        const ending = ENDINGS[reason];
        const { score, grade, parts } = this.computeScore();
        const best = this.getBest();
        const isRecord = score > best;
        if (isRecord) {
            try { localStorage.setItem(CONFIG.bestKey, String(score)); } catch (e) { /* ignora */ }
        }

        const s = this.state;
        const st = this.stats;
        $('end-icon').textContent = ending.icon;
        $('end-title').textContent = ending.title;
        $('end-msg').textContent = reason === 'victory'
            ? `${ending.msg} Dificuldade: ${CONFIG.difficulties[s.difficulty].name}.`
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
            [`${fmt(s.trust)}%`, 'confiança'],
            [`${fmt(s.pollution)}%`, 'poluição'],
            [fmt(s.buildings.length), 'construções'],
            [`${s.techs.length}/${TECHS.length}`, 'tecnologias'],
            [`${s.missionsDone.length}/${MISSIONS.length}`, 'missões'],
            [fmt(s.eventsResolved), 'pedidos atendidos']
        ];
        $('end-stats').innerHTML = items.map(([v, l]) => `<div><strong>${v}</strong><span>${l}</span></div>`).join('');

        const epilogue = this.epilogue(reason);
        $('end-verdict').textContent = epilogue.verdict;
        $('end-epilogue').innerHTML = epilogue.lines.map(l => `<li>${l}</li>`).join('');

        $('end-screen').classList.remove('hidden');
        return true;
    }

    // Retrospectiva das escolhas e uma frase que resume o tipo de gestão
    epilogue(reason) {
        const s = this.state;
        const c = s.chronicle;
        const prog = this.pathCount('progress');
        const pres = this.pathCount('preservation');
        const chose = (id, index) => c.choices.includes(`${id}:${index}`);
        const lines = [];

        if (s.decrees.length) {
            const names = s.decrees.map(id => DECREE_BY_ID[id].name.toLowerCase()).join(', ');
            lines.push(`📜 Assinou ${plural(s.decrees.length, 'decreto', 'decretos')}: ${names}.`);
        } else {
            lines.push('📜 Governou sem assinar nenhum decreto.');
        }
        lines.push(c.forestCut
            ? `🌲 Derrubou ${plural(c.forestCut, 'área', 'áreas')} de mata.`
            : '🌲 Não derrubou nenhuma área de mata.');
        if (c.promisesKept || c.promisesBroken) {
            lines.push(`🤝 Cumpriu ${plural(c.promisesKept, 'promessa', 'promessas')} e quebrou ${fmt(c.promisesBroken)}.`);
        }
        if (s.flood) {
            const f = s.flood;
            lines.push(f.destroyed + f.damaged === 0
                ? '🌊 Atravessou a enchente sem perder nenhum edifício.'
                : `🌊 Na enchente, perdeu ${plural(f.destroyed, 'edifício', 'edifícios')} e teve ${fmt(f.damaged)} danificados.`);
        }
        if (chose('mining', 0)) lines.push('⛏️ Vendeu parte da mata para uma mineradora.');
        if (chose('greenDeal', 0)) lines.push('🌍 Assinou o acordo verde internacional.');
        if (chose('strike', 1)) lines.push('✊ Negou o bônus aos operários em greve.');
        if (chose('flu', 1)) lines.push('🤒 Esperou o surto de gripe passar sem vacinar.');
        if (c.left > 0) lines.push(`🚶 ${plural(c.left, 'morador deixou', 'moradores deixaram')} a cidade por insatisfação ou doença.`);
        lines.push(`👥 A cidade chegou a ${fmt(c.peakPop)} habitantes no seu auge.`);

        const big = s.population >= 900;
        const clean = s.pollution < 30;
        let verdict;
        if (reason !== 'victory') verdict = 'O mandato terminou antes da hora. A cidade seguirá sem você.';
        else if (s.flood && s.flood.destroyed >= 4) verdict = 'A água levou o que o planejamento não protegeu.';
        else if (c.promisesBroken >= 2 && c.promisesBroken > c.promisesKept) verdict = 'Os moradores vão lembrar mais das promessas quebradas do que das obras.';
        else if (big && clean && pres >= prog) verdict = 'Cidade-modelo: EcoCity provou que dá para crescer sem destruir.';
        else if (big && !clean && prog > pres) verdict = 'Próspera e cinzenta: a cidade enriqueceu, mas o ar cobra a conta.';
        else if (big && clean) verdict = 'Uma cidade grande e limpa, construída com pragmatismo.';
        else if (!big && clean) verdict = 'Uma cidade pequena e verde, que nunca chegou a decolar.';
        else verdict = 'Uma gestão de altos e baixos: nem paraíso verde, nem cidade cinzenta.';
        return { verdict, lines };
    }

    /* ===== Jornal e histórico ===== */

    news(text) {
        const s = this.state;
        s.news.unshift({ day: s.day, text });
        s.news = s.news.slice(0, 12);
        this.ui.newsIndex = 0;
        this.renderNews(true);
    }

    weeklyNews() {
        const s = this.state;
        const st = this.stats;
        const weekAgo = s.history[Math.max(0, s.history.length - 7)];
        const growth = weekAgo ? s.population - weekAgo.pop : 0;
        const options = [];
        if (s.pollution > 60) options.push(`Ar pesado: poluição chega a ${fmt(s.pollution)}% e moradores reclamam`);
        if (st.unemploymentRate > 0.2) options.push(`Desemprego atinge ${fmt(st.unemploymentRate * 100)}% e preocupa famílias`);
        if (!st.energyOk) options.push('Apagões viram rotina e comerciantes pedem novas usinas');
        if (s.trust >= 65) options.push(`Pesquisa: ${fmt(s.trust)}% dos moradores confiam na prefeitura`);
        if (s.trust < 25) options.push(`Confiança no prefeito despenca para ${fmt(s.trust)}%`);
        if (s.discontent >= 60) options.push(`Protestos crescem: insatisfação chega a ${fmt(s.discontent)}%`);
        if (growth >= 40) options.push(`Cidade ganha ${fmt(growth)} novos moradores na semana`);
        if (growth <= -20) options.push(`${fmt(-growth)} moradores deixaram a cidade nesta semana`);
        if (st.recyclingRate >= 60) options.push(`Cidade recicla ${fmt(st.recyclingRate)}% do lixo e vira exemplo`);
        if (s.migrants > 80) options.push(`${fmt(s.migrants)} pessoas esperam por moradia na cidade`);
        if (st.balance < 0) options.push('Contas da prefeitura fecham no vermelho');
        if (!options.length) options.push(`Semana ${Math.ceil(s.day / 7)}: cidade segue tranquila com ${fmt(s.population)} habitantes`);
        this.news(pick(options));
    }

    recordHistory() {
        const s = this.state;
        s.history.push({
            day: s.day, pop: s.population, money: s.money,
            hap: Math.round(s.happiness), tru: Math.round(s.trust), pol: Math.round(s.pollution)
        });
        if (s.history.length > CONFIG.maxDays + 5) s.history.shift();
    }

    rotateNews() {
        const n = Math.min(5, this.state.news.length);
        if (n < 2 || !this.ui.running) return;
        this.ui.newsIndex = (this.ui.newsIndex + 1) % n;
        this.renderNews(true);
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

    // Cada construção do mesmo tipo encarece a próxima (terrenos e obras ficam mais caros)
    costOf(type) {
        const mult = Math.min(CONFIG.maxCostMult, 1 + CONFIG.costGrowth * this.count(type))
            * (this.hasDecree('fastLicense') ? 0.8 : 1);
        return Math.round(BUILDINGS[type].cost * mult / 50) * 50;
    }

    forestCost() {
        return this.hasDecree('fastLicense') ? 0 : CONFIG.clearForestCost;
    }

    buildCost(type, col, row) {
        return this.costOf(type) + (this.terrainAt(col, row) === 'f' ? this.forestCost() : 0);
    }

    setTool(type) {
        if (!this.ui.running) return;
        if (type && this.lockReason(type)) {
            this.toast(`🔒 ${BUILDINGS[type].name}: ${this.lockReason(type)}.`, 'warn', 3000);
            return;
        }
        this.ui.tool = type && this.ui.tool !== type ? type : null;
        if (this.ui.tool) this.ui.selectedId = null;
        this.renderToolbar();
        this.renderMap();
        this.renderSelection();
        this.updatePreview();
    }

    onCellClick(col, row) {
        if (!this.ui.running) return;
        const b = this.buildingAt(col, row);
        if (this.ui.tool) {
            const block = this.placeBlock(this.ui.tool, col, row);
            if (block) this.toast(block, 'warn', 2500);
            else this.place(this.ui.tool, col, row);
            return;
        }
        this.select(b ? b.id : null);
    }

    place(type, col, row) {
        const d = BUILDINGS[type];
        const cost = this.buildCost(type, col, row);
        if (this.state.money < cost) {
            this.toast(`Dinheiro insuficiente: ${d.name} custa ${money(cost)} aqui.`, 'danger', 3000);
            this.shake('treasury');
            return;
        }
        const firstOfType = this.count(type) === 0;
        if (this.terrainAt(col, row) === 'f') {
            this.setTerrain(col, row, 'g');
            this.state.chronicle.forestCut++;
        }
        this.state.money -= cost;
        const b = this.addBuilding(type, col, row);
        this.ui.justBuilt = b.id;
        this.progressEvents(type);
        if (firstOfType && type !== 'house') this.news(`${d.icons[0]} Inaugurada a primeira unidade de ${d.name.toLowerCase()} da cidade`);
        this.refresh();
        this.floater(col, row, `−${money(cost)}`, 'neg');
        this.updatePreview();
    }

    select(id) {
        this.ui.selectedId = id;
        this.ui.demolishArmed = false;
        this.renderMap();
        this.renderSelection();
        this.updateRange();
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
        this.ui.justBuilt = b.id;
        this.refresh();
        this.updateRange();
        this.floater(b.col, b.row, `⬆ Nível ${b.level}`, 'pos');
        this.toast(`${iconOf(b)} ${BUILDINGS[b.type].name} melhorado para o nível ${b.level}.`, 'success', 2500);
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
        this.updateRange();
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
        this.addModifier('campaign', c.duration);
        s.campaignCooldown = c.cooldown;
        s.awareness = Math.min(c.maxAwareness, s.awareness + c.awareness);
        this.toast('📢 Campanha lançada! Os moradores estão mais animados e reciclando mais.', 'success');
        this.refresh();
    }

    takeLoan() {
        const s = this.state;
        const l = CONFIG.loan;
        if (!this.ui.running || s.loan) return;
        s.money += l.amount;
        s.loan = { daysLeft: l.days, payment: l.payment };
        this.toast(`🏦 Empréstimo de ${money(l.amount)} liberado. Parcelas de ${money(l.payment)}/dia por ${l.days} dias.`, 'info', 4500);
        this.refresh();
    }

    research(id) {
        const s = this.state;
        const t = TECH_BY_ID[id];
        if (!this.ui.running || !t || s.techs.includes(id) || s.research < t.cost) return;
        s.research -= t.cost;
        s.techs.push(id);
        this.toast(`🔬 Nova tecnologia: <strong>${t.icon} ${t.name}</strong>. ${t.desc}`, 'success', 5000);
        this.news(`Cidade adota ${t.name.toLowerCase()}`);
        this.refresh();
    }

    setView(view) {
        if (!VIEWS[view]) return;
        this.ui.view = view;
        this.renderViews();
        this.renderOverlay();
    }

    cycleView() {
        const keys = Object.keys(VIEWS);
        this.setView(keys[(keys.indexOf(this.ui.view) + 1) % keys.length]);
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
            if (data && data.version === 3 && Array.isArray(data.buildings) && data.day < CONFIG.maxDays
                && typeof data.terrain === 'string' && data.terrain.length === CONFIG.cols * CONFIG.rows) {
                return Object.assign(Game.initialState(data.difficulty, data.seed), data);
            }
        } catch (e) { /* save corrompido */ }
        return null;
    }

    clearSave() {
        try { localStorage.removeItem(CONFIG.saveKey); } catch (e) { /* ignora */ }
    }

    getBest() {
        try { return Number(localStorage.getItem(CONFIG.bestKey)) || 0; } catch (e) { return 0; }
    }

    loadPrefs() {
        try {
            const p = JSON.parse(localStorage.getItem(CONFIG.prefsKey)) || {};
            if (CONFIG.difficulties[p.difficulty]) this.ui.difficulty = p.difficulty;
        } catch (e) { /* ignora */ }
    }

    savePrefs() {
        try { localStorage.setItem(CONFIG.prefsKey, JSON.stringify({ difficulty: this.ui.difficulty })); } catch (e) { /* ignora */ }
    }

    /* ===== Interface: montagem ===== */

    buildMap() {
        const map = $('map');
        map.style.setProperty('--cols', CONFIG.cols);
        map.style.setProperty('--rows', CONFIG.rows);
        for (let row = 0; row < CONFIG.rows; row++) {
            for (let col = 0; col < CONFIG.cols; col++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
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
            const key = BUILD_KEYS[i];
            return `<button class="tool" data-type="${type}" style="--b-color:${d.color}">
                <span class="tool-key">${key}</span>
                <span class="tool-icon">${d.icons[0]}</span>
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

    buildViews() {
        $('views').innerHTML = Object.entries(VIEWS).map(([key, v]) =>
            `<button data-view="${key}" title="${v.name} (tecla V alterna)"><span>${v.icon}</span><span class="view-name">${v.name}</span></button>`).join('');
        $('chart-tabs').innerHTML = Object.entries(CHARTS).map(([key, c]) =>
            `<button data-chart="${key}">${c.label}</button>`).join('');
        $('difficulty').innerHTML = Object.entries(CONFIG.difficulties).map(([key, d]) =>
            `<button data-difficulty="${key}">${d.name}</button>`).join('');
    }

    bindEvents() {
        $('btn-new').addEventListener('click', () => this.newGame());
        $('btn-continue').addEventListener('click', () => this.continueGame());
        $('btn-restart').addEventListener('click', () => this.newGame());
        $('btn-menu').addEventListener('click', () => {
            $('end-screen').classList.add('hidden');
            this.showStartScreen();
        });

        $('difficulty').addEventListener('click', e => {
            const btn = e.target.closest('[data-difficulty]');
            if (!btn) return;
            this.ui.difficulty = btn.dataset.difficulty;
            this.savePrefs();
            this.renderDifficulty();
        });

        document.querySelectorAll('.speed-btn').forEach(btn =>
            btn.addEventListener('click', () => this.setSpeed(Number(btn.dataset.speed))));

        $('tax-control').addEventListener('click', e => {
            const btn = e.target.closest('button[data-tax]');
            if (btn) this.setTax(btn.dataset.tax);
        });
        $('btn-campaign').addEventListener('click', () => this.launchCampaign());
        $('btn-loan').addEventListener('click', () => this.takeLoan());

        // Decretos e promessas
        $('btn-decrees').addEventListener('click', () => this.openModal('decrees'));
        $('decrees-close').addEventListener('click', () => this.closeModal('decrees'));
        $('decree-list').addEventListener('click', e => {
            const btn = e.target.closest('[data-decree]');
            if (btn) this.signDecree(btn.dataset.decree);
        });
        $('promise-box').addEventListener('click', e => {
            if (e.target.closest('[data-act="promise"]')) this.openPromises();
        });
        $('promises-close').addEventListener('click', () => this.closeModal('promises'));
        $('promise-choices').addEventListener('click', e => {
            const btn = e.target.closest('[data-promise]');
            if (btn) this.makePromise(Number(btn.dataset.promise));
        });

        $('views').addEventListener('click', e => {
            const btn = e.target.closest('[data-view]');
            if (btn) this.setView(btn.dataset.view);
        });
        $('chart-tabs').addEventListener('click', e => {
            const btn = e.target.closest('[data-chart]');
            if (!btn) return;
            this.ui.chart = btn.dataset.chart;
            this.renderChart();
        });
        $('tech-list').addEventListener('click', e => {
            const btn = e.target.closest('[data-tech]');
            if (btn) this.research(btn.dataset.tech);
        });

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

        $('decision-choices').addEventListener('click', e => {
            const btn = e.target.closest('[data-choice]');
            if (btn) this.chooseDecision(Number(btn.dataset.choice));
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
            if (this.state.decision) {
                const index = e.key === 'Enter' && this.state.decision.id === 'report' ? 0 : Number(e.key) - 1;
                if (index >= 0 && index < 3) this.chooseDecision(index);
                return;
            }
            if (this.ui.modal) {
                if (e.key === 'Escape') this.closeModal(this.ui.modal);
                return;
            }
            const index = BUILD_KEYS.indexOf(e.key);
            if (index >= 0 && index < BUILD_ORDER.length) {
                this.setTool(BUILD_ORDER[index]);
            } else if (e.key === 'd' || e.key === 'D') {
                this.openModal('decrees');
            } else if (e.key === 'p' || e.key === 'P') {
                this.openPromises();
            } else if (e.key === ' ') {
                e.preventDefault();
                this.togglePause();
            } else if (e.key === 'Escape') {
                if (this.ui.tool) this.setTool(null);
                else this.select(null);
            } else if (e.key === 'v' || e.key === 'V') {
                this.cycleView();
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
        $('start-screen').classList.remove('hidden');
        this.renderDifficulty();
        this.renderViews();
        this.fitMap();
        this.refresh();
    }

    fitMap() {
        const rect = $('map-wrap').getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const pad = window.innerWidth <= 760 ? 12 : 24;
        const size = Math.floor(Math.min((rect.width - pad) / CONFIG.cols, (rect.height - pad) / CONFIG.rows));
        $('map').style.setProperty('--cell', clamp(size, 18, 84) + 'px');
    }

    /* ===== Interface: renderização ===== */

    refresh() {
        this.stats = this.computeStats();
        if (this.ui.running) {
            this.checkMissions();
            this.checkUnlocks();
            this.stats = this.computeStats();
            // Salva também após ações do jogador, não só na virada do dia
            this.save();
        }
        this.renderTopbar();
        this.renderStats();
        this.renderLedger();
        this.renderControls();
        this.renderMap();
        this.renderOverlay();
        this.renderToolbar();
        this.renderHint();
        this.renderSelection();
        this.renderEvents();
        this.renderMissions();
        this.renderTechs();
        this.renderChart();
        this.renderAlerts();
    }

    renderTopbar() {
        const s = this.state;
        const season = this.season();
        $('ui-day').textContent = s.day;
        $('ui-season').textContent = `${season.icon} ${season.name}`;
        $('day-fill').style.width = `${s.day / CONFIG.maxDays * 100}%`;

        const moneyEl = $('ui-money');
        moneyEl.textContent = money(s.money);
        moneyEl.classList.toggle('negative', s.money < 0);

        const bal = this.stats.balance;
        const balEl = $('ui-balance');
        balEl.textContent = `${bal >= 0 ? '+' : '−'}${money(Math.abs(bal))}/dia`;
        balEl.className = `treasury-delta ${bal >= 0 ? 'up' : 'down'}`;

        $('modifiers').innerHTML = s.modifiers.map(m => {
            const d = MODIFIERS[m.id];
            return `<span class="mod-chip" title="${d.name}">${d.icon}<b>${m.days}d</b></span>`;
        }).join('');
    }

    renderSpeed() {
        document.querySelectorAll('.speed-btn').forEach(btn =>
            btn.classList.toggle('active', this.ui.running && Number(btn.dataset.speed) === this.ui.speed));
        $('map-area').classList.toggle('paused', this.ui.running && this.ui.speed === 0);
    }

    renderDifficulty() {
        document.querySelectorAll('#difficulty button').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.difficulty === this.ui.difficulty));
        const d = CONFIG.difficulties[this.ui.difficulty];
        $('difficulty-hint').textContent =
            `Começa com ${money(d.money)}` +
            (d.upkeep < 1 ? ', arrecada mais, gasta menos e tem menos imprevistos. Vale −10% na nota.' : d.upkeep > 1 ? ', arrecada menos, gasta mais e tem mais imprevistos. Vale +10% na nota.' : '.');
    }

    renderViews() {
        document.querySelectorAll('#views button').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.view === this.ui.view));
        $('view-legend').textContent = VIEWS[this.ui.view].legend;
        $('view-legend').hidden = this.ui.view === 'normal';
        $('map-area').classList.toggle('with-legend', this.ui.view !== 'normal');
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

        // Confiança e insatisfação
        const tip = (title, factors) => `${title}\n` + factors.map(([k, v]) => `${k}: +${fmtDec(v)}`).join('\n');
        $('ui-trust').textContent = `${fmt(s.trust)}%`;
        meter('bar-trust', s.trust, level(s.trust, 50, 25));
        $('sub-trust').innerHTML = `${trend(s.trust, st.trustTarget, true)} · bem-estar ${fmt(s.happiness)}%`;
        $('stat-trust').title = tip('Confiança sobe com bons bairros, impostos baixos e promessas cumpridas. Abaixo de 10% por 3 dias, a Câmara tira você do cargo.', st.trustFactors);

        $('ui-discontent').textContent = `${fmt(s.discontent)}%`;
        meter('bar-discontent', s.discontent, s.discontent < 40 ? 'good' : s.discontent < 65 ? 'warn' : 'bad');
        $('sub-discontent').innerHTML = trend(s.discontent, st.discontentTarget, false);
        $('stat-discontent').title = tip('Insatisfação sobe com poluição, desemprego, apagões, fila por moradia e decretos duros. Acima de 85% por 3 dias, vem a revolta.', st.discontentFactors);

        // Bairros
        const nb = st.neighborhood;
        $('ui-neighborhood').textContent = signed(nb);
        meter('bar-neighborhood', (nb + 10) / 30 * 100, nb >= 8 ? 'good' : nb >= 0 ? 'warn' : 'bad');
        const pct = v => `${fmt(v * 100)}%`;
        $('sub-neighborhood').textContent =
            `🌳 ${pct(st.coverage.park)} · 🏫 ${pct(st.coverage.school)} · 🏥 ${pct(st.coverage.hospital)} das casas atendidas`;

        // Poluição
        $('ui-pollution').textContent = `${fmt(s.pollution)}%`;
        meter('bar-pollution', s.pollution, s.pollution < 35 ? 'good' : s.pollution < 65 ? 'warn' : 'bad');
        $('sub-pollution').innerHTML = trend(s.pollution, st.pollutionTarget, false);
        $('stat-pollution').title = 'Fontes de poluição:\n' + [
            ['Indústria e energia', st.industryPollution],
            ['Trânsito', st.traffic],
            ['Lixo não reciclado', st.waste],
            ['Parques e reciclagem', -st.greenReduction],
            [`Mata (${st.forest} áreas)`, -st.forest * CONFIG.forestAbsorb]
        ].map(([k, v]) => `${k}: ${signed(v)}`).join('\n');

        // Energia
        const usage = st.energyProd > 0 ? st.energyCons / st.energyProd * 100 : (st.energyCons > 0 ? 100 : 0);
        $('ui-energy').textContent = `${fmtDec(st.energyCons)}/${fmt(st.energyProd)} MW`;
        meter('bar-energy', usage, usage < 75 ? 'good' : usage <= 100 ? 'warn' : 'bad');
        $('sub-energy').innerHTML = st.energyOk
            ? `Sobram ${fmtDec(st.energyProd - st.energyCons)} MW · ${fmt(st.energyProd ? st.cleanEnergy / st.energyProd * 100 : 0)}% limpa`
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
            ['Comércio', st.commerce],
            ['Indústria', st.production],
            ['Imposto verde', st.greenTax],
            ['Manutenção', -st.upkeep]
        ];
        if (st.loanPayment) rows.push([`Empréstimo (${this.state.loan.daysLeft} dias)`, -st.loanPayment]);
        $('ledger').innerHTML = rows.filter(([, v]) => Math.round(v) !== 0 || v < 0).map(([k, v]) =>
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
            btn.disabled = s.money < c.cost || !this.ui.running;
            btn.textContent = `📢 Lançar campanha · ${money(c.cost)}`;
        }

        const l = CONFIG.loan;
        const loanBtn = $('btn-loan');
        loanBtn.disabled = !!s.loan || !this.ui.running;
        loanBtn.textContent = s.loan
            ? `🏦 Pagando: ${money(s.loan.payment)}/dia por ${plural(s.loan.daysLeft, 'dia', 'dias')}`
            : `🏦 Empréstimo de ${money(l.amount)}`;
        $('loan-hint').textContent = `Devolve ${money(l.payment * l.days)} em ${l.days} parcelas diárias de ${money(l.payment)}.`;

        this.renderGovernment();
    }

    // Cartão "Governo": decretos e promessa em andamento
    renderGovernment() {
        const s = this.state;
        const prog = this.pathCount('progress');
        const pres = this.pathCount('preservation');
        $('path-badge').textContent = prog || pres ? `⚙️ ${prog} · 🌿 ${pres}` : '';
        $('path-badge').title = 'Decretos de progresso e de preservação assinados';

        const btn = $('btn-decrees');
        btn.disabled = !this.ui.running;
        const available = DECREES.filter(d => this.decreeStatus(d).state === 'available').length;
        btn.textContent = s.decreeCooldown > 0
            ? `📜 Decretos · próximo em ${plural(s.decreeCooldown, 'dia', 'dias')}`
            : `📜 Decretos${available ? ` · ${available} disponíveis` : ''}`;
        btn.classList.toggle('btn-glow', this.ui.running && s.decreeCooldown === 0 && available > 0);
        $('decree-hint').textContent = s.decrees.length
            ? `Em vigor: ${s.decrees.map(id => DECREE_BY_ID[id].icon).join(' ')}`
            : 'Leis que não podem ser revogadas. Cada uma traz um ganho e um custo.';

        const box = $('promise-box');
        if (s.promise) {
            const p = PROMISE_BY_ID[s.promise.id];
            const urgent = s.promise.daysLeft <= 2;
            box.innerHTML = `<div class="promise ${urgent ? 'urgent' : ''}">
                <span class="promise-icon">${p.icon}</span>
                <div><strong>${p.text(s.promise)}</strong>
                <span>Faltam ${plural(s.promise.daysLeft, 'dia', 'dias')} · cumprir: +${CONFIG.promise.kept.trust} 🤝 · falhar: ${signed(CONFIG.promise.broken.trust)} 🤝</span></div>
            </div>`;
        } else {
            const wait = s.promiseCooldown > 0;
            box.innerHTML = `<button class="btn btn-secondary btn-block" data-act="promise" ${!this.ui.running || wait ? 'disabled' : ''}>
                🤝 ${wait ? `Nova promessa em ${plural(s.promiseCooldown, 'dia', 'dias')}` : 'Fazer uma promessa'}
            </button>`;
        }
    }

    renderDecrees() {
        const s = this.state;
        const pairs = Object.entries(DECREE_PAIRS).map(([pair, label]) => {
            const cards = DECREES.filter(d => d.pair === pair).map(d => {
                const st = this.decreeStatus(d);
                const action = st.state === 'available'
                    ? `<button class="btn btn-primary small" data-decree="${d.id}">Assinar</button>`
                    : `<span class="decree-status">${st.state === 'signed' ? '✔ ' : ''}${st.text}</span>`;
                return `<article class="decree path-${d.path} ${st.state}">
                    <header><span class="decree-icon">${d.icon}</span><strong>${d.name}</strong><span class="decree-path">${PATHS[d.path]}</span></header>
                    <p class="decree-gain">➕ ${d.gain}</p>
                    <p class="decree-cost">➖ ${d.cost}</p>
                    ${d.impulse ? `<p class="decree-impulse">Ao assinar: ${effectsText(d.impulse)}</p>` : ''}
                    <footer>${action}</footer>
                </article>`;
            }).join('<span class="decree-or">ou</span>');
            return `<section class="decree-pair"><h4>${label}</h4><div class="decree-row">${cards}</div></section>`;
        }).join('');
        $('decree-list').innerHTML = pairs;
        $('decrees-sub').textContent = s.decreeCooldown > 0
            ? `O próximo decreto pode ser assinado em ${plural(s.decreeCooldown, 'dia', 'dias')}.`
            : 'Você pode assinar um decreto agora. Não há como voltar atrás.';
    }

    renderPromiseChoices() {
        const options = this.ui.promiseOptions || [];
        $('promise-choices').innerHTML = options.map((o, i) => {
            const p = PROMISE_BY_ID[o.id];
            return `<button class="choice" data-promise="${i}">
                <span class="choice-key">${p.icon}</span>
                <strong>${p.text(o)}</strong>
                <span>Prazo de ${p.days} dias · ao prometer: +${CONFIG.promise.make} 🤝 · cumprir: +${CONFIG.promise.kept.trust} 🤝 · falhar: ${signed(CONFIG.promise.broken.trust)} 🤝 e +${CONFIG.promise.broken.discontent} 😠</span>
            </button>`;
        }).join('');
    }

    renderMap() {
        const s = this.state;
        const byCell = new Map(s.buildings.map(b => [b.row * CONFIG.cols + b.col, b]));
        const blackout = this.ui.running && !this.stats.energyOk;
        const strike = s.modifiers.some(m => m.id === 'strike');
        let changed = false;
        this.cells.forEach((cell, i) => {
            const b = byCell.get(i);
            const terrain = s.terrain[i];
            const selected = !!b && b.id === this.ui.selectedId;
            const key = `${terrain}|${b ? `${b.id}:${b.type}:${b.level}:${selected}` : ''}`;
            if (cell.dataset.key === key && b?.id !== this.ui.justBuilt) return;
            cell.dataset.key = key;
            changed = true;

            const shade = Math.floor(cellHash(i) * 3);
            cell.className = `cell t-${terrain} g${shade}`;
            cell.classList.toggle('has-building', !!b);
            cell.classList.toggle('selected', selected);
            cell.removeAttribute('title');

            if (!b) {
                if (terrain === 'f') {
                    const trees = ['🌲🌳', '🌳🌲', '🌲🌲', '🌲'][Math.floor(cellHash(i + 7) * 4)];
                    cell.innerHTML = `<span class="trees">${trees}</span>`;
                    cell.title = `Mata · construir aqui custa +${money(this.forestCost())}`;
                } else {
                    cell.innerHTML = '';
                    if (terrain === 'w') cell.title = 'Água';
                }
                return;
            }
            const d = BUILDINGS[b.type];
            cell.style.setProperty('--b-color', d.color);
            cell.title = `${d.name} · nível ${b.level}`;
            cell.classList.toggle('consumer', !!d.energy);
            const anim = b.id === this.ui.justBuilt ? ' just-built' : '';
            const smoke = d.pollution > 0 ? '<span class="smoke"><i></i><i></i><i></i></span>' : '';
            cell.innerHTML = `<div class="building${anim}">
                ${smoke}
                <span class="b-icon">${iconOf(b)}</span>
                ${b.level > 1 ? `<span class="b-level">${b.level}</span>` : ''}
            </div>`;
        });
        this.ui.justBuilt = null;

        const map = $('map');
        map.style.setProperty('--smog', (s.pollution / 100).toFixed(2));
        map.classList.toggle('placing', !!this.ui.tool);
        map.classList.toggle('blackout', blackout);
        map.classList.toggle('strike', strike);
        map.classList.toggle('winter', this.season().name === 'Inverno');
        map.classList.toggle('autumn', this.season().name === 'Outono');
        // Áreas alagadas por alguns dias depois da enchente
        const flooding = s.floodedUntil >= s.day;
        this.cells.forEach((cell, i) => {
            const pos = { col: i % CONFIG.cols, row: Math.floor(i / CONFIG.cols) };
            cell.classList.toggle('flooded', flooding && this.floodRisk(pos) > 0 && !this.isFloodProtected(pos));
        });
        // Células redesenhadas perdem as classes do mapa de calor e do alcance
        if (changed && this.ui.view !== 'normal') this.renderOverlay();
        this.updateRange();
    }

    // Mapas de calor: valor por quadra conforme a visão escolhida
    renderOverlay() {
        const view = this.ui.view;
        const s = this.state;
        $('map').dataset.view = view;
        if (view === 'normal') {
            this.cells.forEach(c => {
                c.classList.remove('heat');
                delete c.dataset.heat;
            });
            return;
        }
        const has = id => s.techs.includes(id);
        const services = s.buildings.filter(b => NEIGHBOR[b.type] && !NEIGHBOR[b.type].nuisance);
        const polluters = s.buildings.filter(b => BUILDINGS[b.type].pollution);

        this.cells.forEach((cell, i) => {
            const col = i % CONFIG.cols;
            const row = Math.floor(i / CONFIG.cols);
            const pos = { col, row };
            const b = this.buildingAt(col, row);
            const terrain = s.terrain[i];
            let color = 'transparent';
            let label = '';

            if (view === 'happy') {
                if (terrain !== 'w' && (!b || b.type === 'house')) {
                    const v = this.houseScore(pos).total;
                    color = v > 0 ? `rgba(60, 207, 126, ${Math.min(0.7, 0.12 + v / 28)})`
                        : v < 0 ? `rgba(239, 91, 91, ${Math.min(0.75, 0.15 - v / 20)})` : 'rgba(255, 255, 255, 0.08)';
                    label = v ? signed(v) : '0';
                }
            } else if (view === 'pollution') {
                let v = 0;
                for (const p of polluters) {
                    const amount = BUILDINGS[p.type].pollution * levelMult(p.level) * (BUILDINGS[p.type].pollution > 0 && has('filters') ? 0.6 : 1);
                    const reach = amount > 0 ? 4 : 3;
                    const d = dist(p, pos);
                    if (d < reach) v += amount * (1 - d / reach);
                }
                if (terrain === 'f') v -= 1.5;
                if (b?.type === 'house') v += 0.4 * (has('buses') ? 0.5 : 1);
                color = v > 0.3 ? `rgba(160, 90, 60, ${Math.min(0.8, v / 12)})`
                    : v < -0.3 ? `rgba(60, 207, 126, ${Math.min(0.45, -v / 8)})` : 'transparent';
                label = v >= 1 ? fmt(v) : '';
            } else if (view === 'flood') {
                const risk = this.floodRisk(pos);
                if (risk) {
                    const safe = this.isFloodProtected(pos);
                    color = safe ? 'rgba(90, 169, 230, 0.4)'
                        : ['', 'rgba(245, 200, 66, 0.35)', 'rgba(245, 150, 66, 0.5)', 'rgba(239, 91, 91, 0.6)'][risk];
                    label = safe ? '🛡' : ['', 'baixo', 'médio', 'alto'][risk];
                }
            } else if (view === 'services') {
                if (terrain !== 'w') {
                    const n = new Set(services.filter(x => (x.col !== col || x.row !== row) && dist(x, pos) <= this.radiusOf(x)).map(x => x.type)).size;
                    color = n ? `rgba(90, 169, 230, ${0.12 + n * 0.14})` : 'rgba(0, 0, 0, 0.12)';
                    label = n ? String(n) : '';
                }
            }
            cell.classList.add('heat');
            cell.style.setProperty('--heat', color);
            if (label) cell.dataset.heat = label;
            else delete cell.dataset.heat;
        });
    }

    // Destaca o alcance do edifício selecionado ou da construção em pré-visualização
    updateRange() {
        this.cells.forEach(c => c.classList.remove('in-range', 'in-range-bad'));
        let center = null;
        let type = null;
        let level = 1;
        if (this.ui.tool && this.ui.hoverCell) {
            center = { col: +this.ui.hoverCell.dataset.col, row: +this.ui.hoverCell.dataset.row };
            type = this.ui.tool;
        } else if (this.selected()) {
            const b = this.selected();
            center = b;
            type = b.type;
            level = b.level;
        }
        const n = type && NEIGHBOR[type];
        const protect = type && BUILDINGS[type].protect;
        if (!center || (!n && !protect)) return;
        const r = n ? this.radiusOf({ type, level }) : protect;
        for (let row = center.row - r; row <= center.row + r; row++) {
            for (let col = center.col - r; col <= center.col + r; col++) {
                if (col < 0 || row < 0 || col >= CONFIG.cols || row >= CONFIG.rows) continue;
                if (col === center.col && row === center.row) continue;
                this.cells[row * CONFIG.cols + col].classList.add(n?.nuisance ? 'in-range-bad' : 'in-range');
            }
        }
    }

    updatePreview() {
        this.cells.forEach(c => {
            c.classList.remove('preview-ok', 'preview-bad');
            delete c.dataset.ghost;
        });
        const cell = this.ui.hoverCell;
        this.updateRange();
        if (!cell || !this.ui.tool || !this.ui.running) {
            this.renderHint();
            return;
        }
        const col = +cell.dataset.col;
        const row = +cell.dataset.row;
        const blocked = !!this.placeBlock(this.ui.tool, col, row);
        const ok = !blocked && this.state.money >= this.buildCost(this.ui.tool, col, row);
        cell.classList.add(ok ? 'preview-ok' : 'preview-bad');
        if (!blocked) cell.dataset.ghost = BUILDINGS[this.ui.tool].icons[0];
        this.renderHint(null, { col, row });
    }

    // Dica sobre o que acontece se construir neste lugar
    placementInsight(type, pos) {
        const s = this.state;
        const block = this.placeBlock(type, pos.col, pos.row);
        if (block) return `<span class="hint-warn">${block}</span>`;
        const terrain = this.terrainAt(pos.col, pos.row);
        const parts = [];
        if (terrain === 'f') {
            const riparian = this.nearTerrain(pos, 'w') ? ' (é mata ciliar: protege da enchente)' : '';
            parts.push(`<span class="hint-warn">🌲 Desmatar: +${money(this.forestCost())} e menos mata para limpar o ar${riparian}</span>`);
        }
        if (type === 'dike') {
            const covered = s.buildings.filter(b => b.type !== 'dike' && this.floodRisk(b) > 0 && dist(b, pos) <= BUILDINGS.dike.protect);
            const fresh = covered.filter(b => !this.isFloodProtected(b)).length;
            parts.push(`<span class="${fresh ? 'hint-good' : ''}">Protege ${plural(covered.length, 'construção em risco', 'construções em risco')} (${fresh} hoje desprotegidas)</span>`);
        } else if (this.floodRisk(pos) && s.day < CONFIG.flood.day && !this.isFloodProtected(pos)) {
            parts.push(`<span class="hint-warn">🌊 Área de risco de enchente${!s.flags.floodKnown && s.day >= CONFIG.flood.rumor ? ' (há rumores de chuva forte)' : ''}</span>`);
        }

        const houses = s.buildings.filter(b => b.type === 'house');
        const r = NEIGHBOR[type] ? this.radiusOf({ type, level: 1 }) : 0;
        if (type === 'house') {
            const hs = this.houseScore(pos);
            const list = hs.items.map(([k, v]) => `${k} ${signed(v)}`).join(', ');
            const cls = hs.total > 0 ? 'hint-good' : hs.total < 0 ? 'hint-warn' : '';
            parts.push(`<span class="${cls}">Este local: <b>${signed(hs.total)} 😊</b>${list ? ` (${list})` : ' · nada por perto'}</span>`);
        } else if (type === 'shop') {
            const st = this.stats;
            const occupancy = st.housing ? Math.min(1, s.population / st.housing) : 0;
            const customers = houses.reduce((sum, h) => sum + (dist(h, pos) <= r + 1 ? BUILDINGS.house.housing * levelMult(h.level) : 0), 0) * occupancy;
            const pct = Math.min(1, customers / CONFIG.shopCustomers);
            parts.push(`<span class="${pct >= 0.8 ? 'hint-good' : 'hint-warn'}">Clientes por perto: <b>${fmt(customers)}</b> (lucro ${fmt(pct * 100)}%)</span>`);
        } else if (NEIGHBOR[type]?.nuisance) {
            const hit = houses.filter(h => dist(h, pos) <= r).length;
            parts.push(hit
                ? `<span class="hint-warn">Vai incomodar ${plural(hit, 'casa', 'casas')} (${signed(NEIGHBOR[type].value)} 😊 cada)</span>`
                : '<span class="hint-good">Nenhuma casa por perto 👍</span>');
        } else if (NEIGHBOR[type]) {
            const covered = houses.filter(h => dist(h, pos) <= r);
            const fresh = covered.filter(h => !this.houseScore(h).found[type]).length;
            parts.push(`<span class="${fresh ? 'hint-good' : ''}">Atende ${plural(covered.length, 'casa', 'casas')}${covered.length ? ` (${fresh} sem ${NEIGHBOR[type].label.toLowerCase()})` : ''}</span>`);
        } else if (type === 'wind') {
            parts.push(this.nearTerrain(pos, 'w')
                ? '<span class="hint-good">🌊 Ao lado da água: +50% de energia</span>'
                : '<span>Longe da água: rende menos</span>');
        }
        return parts.join('');
    }

    renderToolbar() {
        document.querySelectorAll('.tool').forEach(btn => {
            const type = btn.dataset.type;
            const lock = this.lockReason(type);
            btn.classList.toggle('active', this.ui.tool === type);
            btn.classList.toggle('locked', !!lock);
            const cost = this.costOf(type);
            btn.classList.toggle('cant-afford', !lock && this.state.money < cost);
            btn.querySelector('.tool-cost').textContent = money(cost);
            btn.title = lock ? `${BUILDINGS[type].name} · 🔒 ${lock}` : `${BUILDINGS[type].name} — ${BUILDINGS[type].desc}`;
        });
    }

    renderHint(hoverType, pos) {
        const type = hoverType || this.ui.tool;
        const el = $('tool-hint');
        if (!type) {
            el.innerHTML = '<span>Escolha uma construção (teclas <kbd>1</kbd>–<kbd>0</kbd>) e clique num espaço livre. Clique num edifício para ver detalhes. <kbd>V</kbd> alterna os mapas de calor.</span>';
            return;
        }
        const d = BUILDINGS[type];
        const lock = this.lockReason(type);
        if (lock) {
            el.innerHTML = `<strong>${d.icons[0]} ${d.name}</strong><span>${d.desc}</span><span class="hint-warn">🔒 ${lock}</span>`;
            return;
        }
        if (!pos && this.ui.tool === type && this.ui.hoverCell) {
            pos = { col: +this.ui.hoverCell.dataset.col, row: +this.ui.hoverCell.dataset.row };
        }
        const fx = this.effectList(type).slice(0, 4).map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('');
        let extra = '';
        if (pos && this.ui.tool === type) {
            extra = this.placementInsight(type, pos);
        } else {
            const st = this.stats;
            const willBlackout = d.energy && st.energyCons + d.energy > st.energyProd;
            extra = willBlackout ? '<span class="hint-warn">⚠️ Vai faltar energia: construa uma usina antes</span>' : '';
            if (this.ui.tool === type) extra += '<em>Clique no mapa para construir · <kbd>Esc</kbd> cancela</em>';
        }
        el.innerHTML = `<strong>${d.icons[0]} ${d.name} · ${money(this.costOf(type))}</strong>${fx}${extra}`;
    }

    // Lista de efeitos de uma construção, para dicas e painel de seleção
    effectList(type, level = 1, b = null) {
        const d = BUILDINGS[type];
        const s = this.state;
        const has = id => s.techs.includes(id);
        const m = levelMult(level);
        const out = [];
        const n = NEIGHBOR[type];
        const output = b ? this.stats.output[b.id] : null;
        if (d.housing) out.push(['👥 Moradia', `${fmt(d.housing * m)} pessoas`]);
        if (d.jobs) out.push(['💼 Empregos', `${fmt(d.jobs * m)}`]);
        if (d.energyOut) out.push(['⚡ Gera', output ? `${fmtDec(output.energy)} MW agora` : `${fmt(d.energyOut * m)} MW`]);
        if (d.energy) out.push(['⚡ Consome', `${fmtDec(d.energy * m * (type === 'house' && has('efficientHomes') ? 0.6 : 1))} MW`]);
        if (d.commerce) out.push(['💰 Lucro', output ? `${money(output.revenue)}/dia · ${fmt(output.customers)} clientes` : `até ${money(d.commerce * m)}/dia`]);
        if (d.production) out.push(['💰 Produção', output ? `${money(output.revenue)}/dia` : `${money(d.production * m)}/dia`]);
        if (d.recycleCapacity) out.push(['♻️ Recicla lixo de', `${fmt(d.recycleCapacity * m * (has('recyclePlus') ? 1.5 : 1))} moradores`]);
        if (d.research) out.push(['🔬 Inovação', `+${fmtDec(d.research * m)}/dia`]);
        if (d.protect) out.push(['🌊 Protege da enchente', `raio de ${d.protect} quadras`]);
        if (n) out.push([n.nuisance ? '🏘️ Incomoda casas a' : '🏘️ Valoriza casas a', `${this.radiusOf({ type, level })} quadras (${signed(n.value)} 😊)`]);
        if (d.pollution) out.push(['💨 Poluição', signed(d.pollution * m * (d.pollution > 0 && has('filters') ? 0.6 : 1))]);
        const diff = CONFIG.difficulties[s.difficulty] || CONFIG.difficulties.normal;
        out.push(['🔧 Manutenção', `${money(d.upkeep * m * diff.upkeep)}/dia`]);
        return out;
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
        const fx = this.effectList(b.type, b.level, b).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

        let note = '';
        if (b.type === 'house') {
            const hs = this.houseScore(b);
            note = hs.items.length
                ? `<strong>Vizinhança: <span class="${hs.total >= 0 ? 'up' : 'down'}">${signed(hs.total)} 😊</span></strong><br>` +
                  hs.items.map(([k, v]) => `${k} <span class="${v >= 0 ? 'up' : 'down'}">${signed(v)}</span>`).join(' · ')
                : 'Vizinhança vazia. Parques, escolas, hospitais e comércio por perto valorizam a casa.';
        } else if (b.type === 'wind') {
            note = this.nearTerrain(b, 'w') ? '🌊 Ao lado da água: rende 50% mais.' : 'Longe da água: turbinas na beira do rio rendem 50% mais.';
        } else if (b.type === 'shop') {
            note = 'Lucra mais com casas cheias por perto e trabalhadores suficientes.';
        } else if (NEIGHBOR[b.type] && !NEIGHBOR[b.type].nuisance && !isMax) {
            note = 'Melhorar aumenta o alcance em 1 quadra.';
        }
        if (!note && !isMax) note = 'Melhorar aumenta todos os efeitos em 50%, incluindo a manutenção.';

        card.hidden = false;
        card.innerHTML = `
            <div class="sel-head" style="--b-color:${d.color}">
                <span class="sel-icon">${iconOf(b)}</span>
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
            list.innerHTML = '<p class="empty">Nenhum pedido no momento. 🌤️</p>';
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
        const active = MISSIONS.filter(m => !done.has(m.id)).slice(0, 3);
        const html = active.map(m => {
            const [cur, target] = m.progress(this);
            const unit = m.unit || '';
            return `<div class="mission">
                <div class="mission-row">
                    <span class="mission-text">${m.text}</span>
                    <span class="mission-reward">${money(m.reward)}</span>
                </div>
                <div class="mission-progress">
                    <div class="meter"><div class="meter-fill" style="width:${clamp(cur / target * 100, 0, 100)}%"></div></div>
                    <span>${fmt(Math.min(cur, target))}${unit}/${fmt(target)}${unit}</span>
                </div>
            </div>`;
        }).join('');
        $('missions-list').innerHTML = html || '<p class="empty">Todas as missões cumpridas! 🏆</p>';
    }

    renderTechs() {
        const s = this.state;
        const st = this.stats;
        $('research-points').textContent = `${fmtDec(s.research)} pts`;
        $('research-hint').innerHTML = st.research > 0
            ? `Escolas geram <b>+${fmtDec(st.research)}</b> ponto${st.research === 1 ? '' : 's'} por dia.`
            : 'Construa escolas para gerar pontos de inovação.';
        $('tech-list').innerHTML = TECHS.map(t => {
            const done = s.techs.includes(t.id);
            const can = !done && s.research >= t.cost && this.ui.running;
            return `<div class="tech ${done ? 'done' : ''}">
                <span class="tech-icon">${t.icon}</span>
                <div class="tech-body">
                    <strong>${t.name}</strong>
                    <span>${t.desc}</span>
                </div>
                ${done ? '<span class="tech-done">✔</span>'
                    : `<button class="btn ${can ? 'btn-primary' : 'btn-ghost'} small" data-tech="${t.id}" ${can ? '' : 'disabled'}>${t.cost} pts</button>`}
            </div>`;
        }).join('');
    }

    renderChart() {
        const key = this.ui.chart;
        const meta = CHARTS[key];
        document.querySelectorAll('#chart-tabs button').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.chart === key));
        const h = this.state.history;
        const svg = $('chart');
        if (h.length < 2) {
            svg.innerHTML = '';
            $('chart-meta').textContent = 'O gráfico aparece depois do primeiro dia.';
            return;
        }
        const vals = h.map(meta.get);
        let min = Math.min(...vals, meta.min ?? Infinity);
        let max = Math.max(...vals, meta.max ?? -Infinity);
        if (max - min < 1) { max += 1; min -= 1; }
        const W = 300;
        const H = 90;
        const x = d => (d - 1) / (CONFIG.maxDays - 1) * W;
        const y = v => H - 4 - (v - min) / (max - min) * (H - 8);
        const pts = h.map(p => `${x(p.day).toFixed(1)},${y(meta.get(p)).toFixed(1)}`);
        const last = h[h.length - 1];
        const zero = min < 0 && max > 0 ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="chart-zero"/>` : '';
        svg.innerHTML = `
            <defs><linearGradient id="chart-grad" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stop-color="${meta.color}" stop-opacity="0.45"/>
                <stop offset="1" stop-color="${meta.color}" stop-opacity="0"/>
            </linearGradient></defs>
            ${zero}
            <polygon points="${x(h[0].day)},${H} ${pts.join(' ')} ${x(last.day)},${H}" fill="url(#chart-grad)"/>
            <polyline points="${pts.join(' ')}" fill="none" stroke="${meta.color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
            <circle cx="${x(last.day)}" cy="${y(meta.get(last))}" r="3" fill="${meta.color}"/>`;
        $('chart-meta').innerHTML = `Agora <b>${meta.fmt(meta.get(last))}</b> · mín ${meta.fmt(Math.min(...vals))} · máx ${meta.fmt(Math.max(...vals))}`;
    }

    renderNews(animate) {
        const n = this.state.news[this.ui.newsIndex] || this.state.news[0];
        const el = $('news-text');
        el.textContent = n ? `Dia ${n.day} · ${n.text}` : '';
        if (animate) {
            el.classList.remove('news-in');
            void el.offsetWidth;
            el.classList.add('news-in');
        }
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
            else if (s.pollution >= 70) alerts.push(['warn', '💨 Poluição alta: construa parques e reciclagem']);

            if (k.blackout > 0) alerts.push(['danger', `⚡ Apagões graves! Cidade para em ${left(g.blackout, k.blackout)}`]);
            else if (!st.energyOk) alerts.push(['warn', `⚡ Energia insuficiente (falta ${fmt(st.energyShortage * 100)}%): construa uma usina`]);

            if (k.discontent > 0) alerts.push(['danger', `😡 Revolta em ${left(g.discontent, k.discontent)}!`]);
            else if (s.discontent >= 70) alerts.push(['warn', `😠 Insatisfação em ${fmt(s.discontent)}%: a revolta começa em ${CONFIG.limits.discontent}%`]);
            if (k.trust > 0) alerts.push(['danger', `🗳️ Moção de desconfiança em ${left(g.trust, k.trust)}!`]);
            else if (s.trust <= 20) alerts.push(['warn', `🤝 Confiança em ${fmt(s.trust)}%: cumpra promessas e atenda pedidos`]);
            if (s.happiness < 30 && !k.discontent) alerts.push(['warn', `😞 Moradores estão indo embora (${fmt(s.population)} restantes)`]);

            // Contagem regressiva da enchente
            const toFlood = CONFIG.flood.day - s.day;
            if (s.flags.floodKnown && toFlood > 0) {
                const type = toFlood <= 5 ? 'danger' : s.day >= CONFIG.flood.warning ? 'warn' : 'info';
                alerts.push([type, `🌊 Enchente em ${plural(toFlood, 'dia', 'dias')} · ${fmt(this.floodProtection() * 100)}% das casas em risco protegidas`]);
            }

            if (s.money < 0) alerts.push(['danger', `💸 Orçamento negativo! Falência em ${left(g.debt, k.debt)}`]);
            else if (st.balance < 0) alerts.push(['warn', `📉 A cidade gasta mais do que arrecada (${money(st.balance)}/dia)`]);

            // Aviso de inverno: a energia solar cai
            const daysToNext = CONFIG.seasonLength - ((s.day - 1) % CONFIG.seasonLength);
            const next = this.season(s.day + daysToNext);
            if (daysToNext <= 3 && next.name === 'Inverno' && s.day + daysToNext <= CONFIG.maxDays) {
                alerts.push(['info', `❄️ Inverno em ${plural(daysToNext, 'dia', 'dias')}: solar −25% e consumo +15%`]);
            }
        }

        $('alerts').innerHTML = alerts.map(([type, text]) => `<div class="alert-chip ${type}">${text}</div>`).join('');
    }

    showDecision() {
        const s = this.state;
        if (!s.decision) return;
        const d = this.currentDecision();
        $('decision-icon').textContent = d.icon;
        $('decision-title').textContent = d.title;
        $('decision-text').textContent = d.text;
        $('decision-choices').innerHTML = d.choices.map((c, i) => {
            const fx = this.decisionFx(c);
            const fxText = effectsText(fx);
            const cantPay = fx.money < 0 && s.money < -fx.money;
            const details = [fxText, c.note].filter(Boolean).join(' · ') || (d.id === 'report' ? 'Voltar ao jogo' : 'Sem efeitos');
            return `<button class="choice" data-choice="${i}" ${cantPay ? 'disabled' : ''}>
                <span class="choice-key">${i + 1}</span>
                <strong>${c.label}</strong>
                <span>${cantPay ? 'Dinheiro insuficiente' : details}</span>
            </button>`;
        }).join('');
        $('decision').classList.remove('hidden');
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
