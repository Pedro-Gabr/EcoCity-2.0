# EcoCity 2.0 - Simulador de Sustentabilidade

🌍 **Construa e gerencie uma cidade sustentável!**

Um jogo web em que você é o prefeito de uma cidade e precisa fazê-la crescer por 100 dias, equilibrando desenvolvimento econômico com preservação ambiental. Cada partida tem um mapa novo, com rio, lagoa e matas.

## 🎮 Como Jogar
1. Escolha a dificuldade e comece um novo jogo
2. Escolha uma construção na barra inferior (teclas `1`–`0`) e clique num espaço livre. Construir na mata custa mais e reduz a natureza que limpa o ar; na água não dá
3. Antes de construir, veja a dica embaixo do mapa: ela mostra quanto aquele lugar valoriza uma casa, quantas casas um serviço atende ou quantas uma indústria incomoda
4. Use os **mapas de calor** (tecla `V`) para ver bairros, poluição e serviços
5. Clique num edifício para ver o que ele produz agora, melhorá-lo (até o nível 3) ou demoli-lo
6. Pesquise tecnologias com os pontos gerados pelas escolas
7. Atenda aos pedidos da população, cumpra missões e tome decisões nos dilemas que aparecem
8. Sobreviva aos 100 dias e receba uma nota final (S, A, B, C, D ou F)

**Atalhos:** `1`–`0` construções · `Espaço` pausa/continua · `V` mapas de calor · `Esc` cancela · `1`/`2` escolhem nos dilemas · clique direito cancela a construção

## 🏗️ Construções
| | Construção | Custo inicial | Efeito |
|---|---|---|---|
| 🏠 | Residencial | $1.200 | Moradia para 60 pessoas (vira 🏘️ e 🏢 ao melhorar) |
| 🏪 | Comércio | $2.000 | 25 empregos e lucro conforme os moradores por perto |
| 🏭 | Indústria | $3.000 | 60 empregos e produção, mas polui e incomoda casas vizinhas |
| 🛢️ | Termelétrica | $2.500 | 45 MW baratos, porém muito poluentes |
| ☀️ | Usina Solar | $4.000 | 22 MW limpos (menos no inverno) |
| 🌬️ | Eólica | $4.500 | 24 MW limpos, +50% ao lado da água (exige pesquisa) |
| 🌳 | Parque | $1.500 | Reduz a poluição e valoriza casas num raio de 2 quadras |
| ♻️ | Reciclagem | $3.500 | Recicla o lixo de 300 moradores |
| 🏫 | Escola | $4.000 | Valoriza casas num raio de 3 quadras e gera pontos de inovação |
| 🏥 | Hospital | $5.000 | Valoriza casas num raio de 3 quadras (liberado com 300 habitantes) |

Cada construção do mesmo tipo encarece a próxima em 4%. Cada nível a mais aumenta os efeitos em 50% (e a manutenção também), e serviços ganham +1 quadra de alcance.

## 🏘️ Bairros
Cada casa recebe pontos pela vizinhança: parque (+6), escola (+5), hospital (+5), comércio (+3), beira-rio (+3) e mata ao lado (+2). Indústrias a 1 quadra (−6 cada) e termelétricas a 2 quadras (−8 cada) atrapalham. A média dos bairros entra direto na felicidade da cidade.

## 🔬 Pesquisa
Energia eólica, casas eficientes, coleta seletiva, painéis de alta eficiência, ônibus elétricos, economia criativa, filtros industriais, rede inteligente e telhados verdes.

## ⚖️ Como a cidade funciona
- **Economia:** impostos dos moradores e trabalhadores, lucro do comércio e da indústria, menos a manutenção. Dá para pegar um empréstimo de $5.000 e pagar em 30 parcelas.
- **Estações:** verão, outono, inverno e primavera mudam a produção solar e eólica e o consumo de energia.
- **População:** cidades felizes, com vagas de emprego e bons bairros atraem novos moradores, que precisam de casas. Cidades infelizes perdem moradores.
- **Felicidade e poluição** caminham aos poucos em direção a uma meta. Passe o mouse sobre elas para ver os fatores.
- **Dilemas:** mineradora, festival, temporal, onda de calor, acordo verde, greve, surto de gripe e outros pausam o jogo e pedem uma escolha.
- **Derrotas:** poluição crítica, revolta popular, apagões graves, falência ou cidade fantasma. Os alertas avisam alguns dias antes.
- **Nota:** meio ambiente, natureza e reciclagem pesam conforme o tamanho da cidade, então não adianta deixar a vila parada.
- O progresso é **salvo automaticamente** no navegador e o melhor resultado fica registrado.

## 🚀 Tecnologias
- HTML5
- CSS3
- JavaScript (ES6+), sem dependências

Para rodar localmente, sirva a pasta com qualquer servidor estático (por exemplo, `python -m http.server`) e abra o endereço no navegador.

## 🌐 Jogue Online
https://pedro-gabr.github.io/EcoCity-2.0/
