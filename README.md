# Vetor Zero 4.1 | Estação Ártemis

FPS tático original para computador, celular e tablet. Um jogador enfrenta equipes locais de bots em dez operações. A partida roda no próprio navegador e funciona sem servidor de jogo. A publicação no GitHub Pages disponibiliza o jogo para visitantes. Cada visitante joga uma sessão independente.

## Atualizar o Vetor-zero pelo CMD do Windows

A pasta compactada inclui o projeto completo, tanto as mudanças da v4 quanto o ajuste tático da v4.1. O comando de extração remove o diretório externo `cs-webgl-tatico`. O arquivo `index.html` precisa ficar ao lado de `.nojekyll` na raiz do repositório.

Primeiro, confira a cópia de trabalho.

```bat
cd /d "%USERPROFILE%\Vetor-zero"
git status
git remote -v
```

Confira se está na branch `main` de `glmaximo/Vetor-zero`. Se o Git listar arquivos locais alterados ou novos, salve seu trabalho antes da extração. Ela substitui os arquivos com nomes iguais. Se a árvore estiver limpa, atualize a branch. Interrompa se a atualização falhar.

```bat
git pull --ff-only origin main
tar -xf "%USERPROFILE%\Downloads\cs-webgl-tatico-v4.1-github.zip" --strip-components 1
git status
python -m http.server 8000
```

Acesse [o teste local](http://localhost:8000/). Se o Windows usar o inicializador Python, o comando equivalente é `py -m http.server 8000`. Os módulos ES precisam de um servidor HTTP. Abrir o HTML por duplo clique pode bloquear as importações. Encerre o servidor com Ctrl+C.

Confirme o que será incluído no commit. Se houver mudanças inesperadas, revise antes de enviá-las.

```bat
git add .
git diff --cached --stat
git commit -m "Release v4: Vetor Zero 4.1, IA de esquadrao, 10 operacoes e controles mobile"
git push origin main
```

O GitHub Pages deve publicar a branch `main` a partir de `/(root)`. Acompanhe [Actions](https://github.com/glmaximo/Vetor-zero/actions) e abra [Vetor Zero](https://glmaximo.github.io/Vetor-zero/) após o deploy. Confira a marca 4.1 no topo. Use Ctrl+F5 se a tela antiga ficar em cache. Se a branch remota mudar durante o teste, revise e integre as alterações antes de repetir o envio. Evite sobrescrever o histórico remoto.

## Operações

| Nº | Missão | Regras e objetivo |
| --- | --- | --- |
| 01 | Fronteira Tática | CT defende A ou B. TR leva a C4. Rodadas de 4, 6 ou 10 min e C4 de 45 s. Série de até 16 rodadas, vitória com 9, ou 24 rodadas e vitória com 13. Troca de lado na metade, empate possível. |
| 02 | Invasão à Sala de Troféus | CT, 5 contra 4. B já está armado no segundo andar. Rompa a porta de madeira ou use o acesso lateral e a escada interna. Desarme antes dos 40 s, incluindo 5 s para o kit. |
| 03 | Cerco à Cúpula do Radar | CT, 6 min. Elimine os cinco atiradores. Atravessar correndo uma linha de tiros aumenta a supressão. Fique imóvel no marcador do radar e mantenha F pressionado por 3 s. A morte do jogador encerra a tentativa. |
| 04 | Protocolo Silêncio | CT, 6 min. Infiltração noturna. Oculto, suspeito e alarme geral. Tiros abertos, impactos perto da patrulha, corpos visíveis e exposição contínua alertam os guardas. O alarme ativa holofotes e até dois reforços blindados que ocupam vagas da patrulha. Elimine a oposição. |
| 05 | Duelo de Snipers nas Torres | 6 min. Equipes em torres opostas. Scout e AWP. Um brilho de meio segundo antecipa o tiro. Atire parado. Segure Shift para estabilizar a mira. |
| 06 | Resgate sob Fogo | CT, 8 min. Entre em A e B, colete os dois alvos de inteligência com F e extraia na Trilha Sul. Pode levar as duas maletas juntas ou separadamente. Transportá-las reduz a velocidade em 15% e o saque de armas longas fica mais demorado. Há interceptações no retorno. A morte do jogador encerra a tentativa. |
| 07 | Defesa do Complexo B | CT, 6 ondas de até 4 min. Incursão leve, rifles com fumaça, escopetas com flash, precisão, escudos com fogo e blindados pesados. Elimine a onda antes que B fique sob controle exclusivo dos invasores por 8 s. Uma derrota encerra a defesa. A loja reabre por 15 s entre ondas. |
| 08 | Economia de Guerra | Até 12 rodadas. Seu lado recomeça de pistola, sem colete e com oito cartuchos na reserva inicial. A loja restringe armas primárias. Passe sobre um rifle se estiver sem arma primária ou use G. Vale a regra de demolição. |
| 09 | Alvo de Alto Valor | CT, 7 min. Comandante com 250 PV e quatro guardas. Dois avançam à frente com escudos, dois protegem a retaguarda. Elimine o comandante antes da fuga ao norte. |
| 10 | Guerra Prolongada | Conquista 6 contra 6 com IA Global. Duração padrão de 20 min, com opções de 15 e 25 min. Campo, pátio e B alternam a cada 100 s. Acumule 5 s de domínio exclusivo para capturar um setor neutro. Uma retomada reverte o progresso adversário. A equipe pontua por tempo de controle sem disputa. Retorno após 4 s. A IA avalia a faixa mais usada pelo jogador. |

As operações 01, 05, 08 e 10 aceitam escolha de facção. Nas demais, o objetivo determina a equipe. Ajuste MR16/MR24 e a duração da Guerra Prolongada em Configurações antes de iniciar. A seleção de tempo no briefing se aplica às operações 01 e 08.

## Controles de computador

| Comando | Ação |
| --- | --- |
| WASD e mouse | Andar e olhar. Clique na área 3D para capturar o ponteiro. As setas também giram a câmera. |
| Shift, Ctrl, Alt esquerdo + W, Espaço | Passo silencioso ou estabilização da luneta, agachar, correr com gasto de fôlego, pular |
| Q / E | Inclinar à esquerda / direita. A câmera respeita obstáculos próximos. |
| Mouse 1 ou H | Disparar ou lançar a granada equipada |
| Mouse 2 | Mira 1,5× ou luneta 2,5× e 6×. Na Glock alterna a rajada. Na USP alterna o supressor. |
| 1 / 2 / 3 / 4 | Primária, pistola, faca, granada. Pressione 4 novamente para alternar. |
| 5 / 6 / 7 / M | Zeus, erguer ou recolher escudo, M72 LAW, aplicar Medi-Shot |
| Z / T / X / C / V | HE, flash, fumaça, incendiária ou Molotov, isca |
| R / B | Recarregar / comprar na região de início nos primeiros 22 s. O modo 10 libera a loja durante a partida. |
| F | Segure parado para plantar, desarmar ou instalar a carga do radar. Toque para recolher alvo, abrir porta, recolher arma ou inspecionar. Uma porta trancada requer disparos. |
| I / G | Inspeção direta / recolher arma próxima ou largar a equipada. Mire no aliado para entregar. |
| Tab / Esc ou P | Placar / pausa. Clique quando eliminado para trocar de aliado observado. |

O kit reduz o desarme de 10 para 5 segundos. O Medi-Shot recupera 50 PV até o limite de 110. Um capacete absorve parte do primeiro disparo leve ou médio na cabeça e se solta. Calibres pesados continuam letais contra operadores comuns. Madeira e vidro permitem penetração com perda de dano. Metal reforçado bloqueia os tiros.

## Celular e tablet

A detecção por toque ativa o painel na tela. A chave **Controles por toque** permite alternar entre esse painel e o mouse em computadores híbridos. Use a tela horizontal e o botão de tela cheia quando o navegador permitir. Em retrato, a simulação de combate fica suspensa.

- Arraste o joystick com o polegar esquerdo. Um deslocamento curto silencia os passos. Passe da marca acima do controle para manter a corrida. Toque no centro para cancelar.
- Arraste na área livre para girar. Os dois botões circulares de tiro também permitem arrastar para controlar o recuo.
- Use ADS, R, as setas de salto e agachamento, Q e E para inclinar, Fôlego para estabilizar e o botão de ação para interações. Segure o botão de ação durante o desarme.
- Os números seguem os mesmos slots do teclado. 4 alterna granadas, G recolhe ou larga, + aplica o Medi-Shot. Toque novamente em Placar, agachar, inclinação ou Fôlego para desativar.
- Ajuste a sensibilidade na tela de configurações. Em aparelhos com limitação térmica, use Leve e 75%. O desempenho depende de GPU, resolução e navegador.

## Calibração e avaliação tática

Veterano é a dificuldade padrão. Os tempos nominais após adquirir um alvo são 550 ms para Recruta, 320 ms para Tático, 220 ms para Veterano e 150 ms para Global. Há variação de reação, tempo para girar, erro angular e penalidade de movimento. Os bots precisam ver o alvo para efetuar o disparo de combate. Ruídos e relatos da equipe orientam deslocamento e pré-mira. A dificuldade Global adiciona espiadas curtas e simulação de desarme. A memória de rotas da operação 10 fica na partida atual.

A avaliação considera até 35 pontos por precisão, 20 pela proporção de impactos na cabeça, 20 pela fração média de tempo restante e 25 pela preservação de vida. A precisão usa projéteis, inclusive os chumbos das escopetas. O cálculo exclui fogo, explosivos, faca e equipamentos. Em Guerra Prolongada o tempo é o saldo na primeira captura da equipe, pois o confronto sempre termina no cronômetro. S exige vitória e pelo menos 83 pontos, A exige vitória e 68, B começa em 47. As demais pontuações recebem C.

## Changelog e arquivos

A v4 substitui a cidade da v3 pela Estação Ártemis, com aproximadamente 220 × 160 m, dois pisos, trilhas, torres, cúpula, vidros e portas. Acrescenta inclinação, fôlego, carregadores, miras ópticas com dois passes, visor de equipe, anatomia articulada, capacetes e suporte multitoque. Mantém os modelos da v3, inclusive as variantes de facção, e inclui M9, M72 e o acabamento Tigre.

A v4.1 recalibra a percepção e a formação dos esquadrões, adiciona combate em pares, uso contextual dos utilitários, alertas, interceptações e os dez objetivos acima. A avaliação final e os indicadores de missão usam o estado da partida. A simulação limita o delta de quadro a 50 ms e subdivide o avanço em passos de até 1/90 s.

Comparação completa do pacote cumulativo com a v3 original, com dois arquivos novos e 35 atualizados.

| Pasta | Novos | Atualizados |
| --- | --- | --- |
| raiz | — | `index.html`, `README.md` |
| `styles` | `mobile.css` | `main.css`, `hud.css` |
| `src` | — | `main.js` |
| `src/config` | — | `settings.js`, `economy.js` |
| `src/core` | `MobileControls.js` | `Context.js`, `Engine.js`, `InputManager.js`, `ObjectPool.js`, `Physics.js` |
| `src/entities` | — | `BotAI.js`, `CharacterModel.js`, `Player.js` |
| `src/maps` | — | `MapBuilder.js`, `TacticalMap.js` |
| `src/missions` | — | `MissionManager.js` |
| `src/weapons` | — | `Viewmodel.js`, `WeaponCatalog.js`, `WeaponSystem.js` |
| `src/audio` | — | `SpatialAudio.js` |
| `src/ui` | — | `BuyMenu.js`, `HUDManager.js`, `Radar.js` |
| `assets/textures` | — | `op-1.webp`, `op-2.webp`, `op-3.webp`, `op-4.webp`, `op-5.webp`, `op-6.webp`, `op-7.webp`, `op-8.webp`, `op-9.webp`, `op-10.webp` |

Foram preservados `.nojekyll`, `src/core/Three.js`, a distribuição local e suas licenças em `vendor`, o rádio, as fontes e os arquivos ocultos de estrutura. Nenhum arquivo da v3 foi removido.

## Ambiente e licenças

Use um navegador atualizado com WebGL2. O mapa de importação usa Three.js 0.170.0 e complementos pelo unpkg. Em falha ou após 2,2 s sem resposta, o carregador utiliza o conjunto de módulos locais de `vendor`. Não é necessário instalar Node ou compilar. A geometria, os modelos e as texturas são procedurais. As imagens das operações foram renderizadas no cenário do jogo. As chamadas de rádio em MP3 ficam no próprio pacote. As licenças estão em `vendor/LICENSE` e `assets/fonts/`. O XP da v3 é conservado no armazenamento local. As preferências da edição 4.1 usam chaves próprias.
