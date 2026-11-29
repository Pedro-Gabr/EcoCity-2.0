# EcoCity 2.0 - Simulador de Sustentabilidade

🌍 **Construa e gerencie uma cidade sustentável!**

Um jogo web em que você é o prefeito de uma cidade e precisa fazê-la crescer por 100 dias, equilibrando desenvolvimento econômico com preservação ambiental.

## 🎮 Como Jogar
1. Escolha uma construção na barra inferior (ou teclas `1`–`5`) e clique em um espaço livre do mapa
2. Clique em um edifício para ver seus efeitos, melhorá-lo (até o nível 3) ou demoli-lo
3. Acompanhe os indicadores: população, felicidade, poluição, energia, empregos e reciclagem
4. Ajuste os impostos e lance campanhas ambientais
5. Resolva eventos e cumpra missões para ganhar dinheiro extra
6. Sobreviva aos 100 dias e receba uma nota final (S, A, B, C, D ou F)

**Atalhos:** `1`–`5` construções · `Espaço` pausa/continua · `Esc` cancela · clique direito cancela a construção

## 🏗️ Construções
| | Construção | Custo | Efeito |
|---|---|---|---|
| 🏠 | Residencial | $1.500 | Moradia para 100 pessoas |
| 🏭 | Indústria | $3.000 | 50 empregos, consome energia e polui |
| ☀️ | Usina Solar | $3.500 | Gera 30 MW de energia limpa |
| 🌳 | Parque | $2.500 | Lazer para 150 moradores e reduz a poluição |
| ♻️ | Reciclagem | $3.500 | Recicla o lixo de 250 moradores |

Cada nível a mais aumenta todos os efeitos em 50%, inclusive a manutenção.
**Vizinhança:** casas com parques ao lado ficam mais felizes; casas ao lado de indústrias, menos.

## ⚖️ Como a cidade funciona
- **Economia:** todo dia a prefeitura arrecada impostos dos moradores e trabalhadores e paga a manutenção dos edifícios.
- **População:** cidades felizes e com vagas de emprego atraem novos moradores, que precisam de casas. Cidades infelizes perdem moradores.
- **Felicidade e poluição** caminham aos poucos em direção a uma meta calculada a partir da situação da cidade. Passe o mouse sobre a felicidade para ver os fatores.
- **Derrotas:** poluição crítica, revolta popular, apagões graves, falência ou cidade fantasma. Os alertas avisam alguns dias antes.
- O progresso é **salvo automaticamente** no navegador e o melhor resultado fica registrado.

## 🚀 Tecnologias
- HTML5
- CSS3
- JavaScript (ES6+), sem dependências

Para rodar localmente, basta abrir o `index.html` no navegador ou servir a pasta com qualquer servidor estático.

## 🌐 Jogue Online
https://pedro-gabr.github.io/EcoCity-2.0/
