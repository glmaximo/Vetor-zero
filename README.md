# Vetor Zero III · Operações em Alcázar

FPS tático original para uma pessoa, com aliados e adversários controlados pelo computador. O pacote é um site estático em HTML, CSS e ES Modules. A partida, os bots e a renderização são locais. Não há servidor de partidas, contas ou multijogador em rede.

## Jogar localmente

Extraia o ZIP. Abra o terminal no diretório que contém a pasta do projeto e execute com Python 3.

```sh
cd cs-webgl-tatico-v3
python -m http.server 8000
```

Abra [http://localhost:8000/](http://localhost:8000/) em um navegador de computador com WebGL2, mapas de importação, teclado e mouse. Mantenha o servidor em execução. Use Ctrl+C no terminal para encerrá-lo. Abrir o HTML com um duplo clique pode bloquear os módulos.

Escolha uma operação, uma facção e o nível da IA. Clique em **Iniciar operação**. Autorize a captura do mouse se o navegador solicitar. Para uma primeira partida curta, experimente **Invasão ao Palácio** como CT. Seu esquadrão já tem kit de desarme, rifle e granadas. Avance até A, procure o marcador da C4 e mantenha E pressionado por cinco segundos sem se mover.

## Publicação no GitHub Pages

1. Crie um repositório ou use um repositório de site estático. Se já houver um site na raiz, escolha um diretório separado para preservar o conteúdo existente.
2. Para publicar na raiz do site, coloque o **conteúdo** de `cs-webgl-tatico-v3` na raiz da branch de publicação. Inclua `.nojekyll`, `index.html`, `README.md`, `styles`, `src`, `assets` e `vendor`. Se usar Git, o comando `git add .` nessa pasta inclui os arquivos ocultos. Faça o commit e envie a branch ao GitHub.
3. Em **Settings → Pages**, use a publicação a partir de uma branch. Selecione a branch com os arquivos, por exemplo `main`, e a raiz `/(root)`. Salve.
4. Abra a URL exibida pelo Pages após a publicação. Se optou por manter a pasta dentro do site, acrescente `/cs-webgl-tatico-v3/` ao endereço publicado.
5. Se a tela parar na inicialização, confira o console do navegador e a aba de rede. Uma resposta HTML em um caminho de módulo JS costuma indicar um diretório incorreto ou um nome de arquivo com capitalização diferente. Confira também a aceleração gráfica e a disponibilidade de WebGL2.

Não há instalação de dependências ou etapa de build. O mapa de importação fixa Three.js e seus complementos na versão 0.170.0 do unpkg. Em falha de rede ou demora superior a 2,2 segundos, o carregador usa o conjunto completo equivalente em `vendor/`. Mantenha essa pasta na publicação. As duas distribuições devem ser atualizadas juntas. Imagens de missão, fontes e rádio são locais.

## Calibração da v2 para a v3

- **Estrutura.** O HTML único da v2 foi separado em módulos nativos. Controles, regras de C4, armas, modelos e HUD foram reaproveitados. O tamanho dos esquadrões e a condição de vitória agora pertencem à operação.
- **Física.** O limite de tempo por quadro caiu de 160 para 50 ms. A simulação usa subpassos de até 1/90 s. Uma grade espacial de 4 m filtra colisores e raios. O personagem desliza pelos contatos, acompanha rampas, desacelera ao inverter a direção e recupera a precisão ao parar.
- **Combate.** Cada arma tem uma sequência reproduzível de recuo. A dispersão varia com velocidade, postura e salto. A primeira bala recebe um bônus de precisão quando o agente está parado. Cabeça, tronco, braços e pernas usam multiplicadores de 4, 1, 0,85 e 0,75. Uma barreira penetrável pode reduzir o dano de um tiro. A proteção do capacete, a armadura, a distância para escopetas e o escudo frontal também entram no cálculo.
- **IA.** O tempo de reação depende da dificuldade, da situação e da última baixa próxima. Os agentes escolhem compras econômicas, forçadas ou completas, procuram cobertura, reagem a tiros, coordenam a aproximação e podem interromper um desarme para conferir a área. A navegação é recalculada quando um painel quebra.
- **Gráficos.** Geometrias estáticas agrupadas por material, seleção por campo de visão e oclusão, instâncias para elementos repetidos, modelos indexados, menos detalhes distantes e reservas reutilizáveis para estojos, traçantes, impactos, granadas, fogo e fumaça. As sombras do cenário são armazenadas e os agentes têm sombras de contato, realce de bordas e indicação de aliados próximos.
- **Som e interface.** O áudio espacial segue a câmera, inclusive em modo espectador. O radar mostra o cone de visão, a região, os objetivos, a última posição conhecida de inimigos e as iscas. O placar registra abates, assistências, mortes e saldo dos aliados. A rodada destaca um MVP.

## Operações

Navegue com as setas, os botões ou arrastando os cartões. O tempo ajustável oferece 2:45, 4:00 ou 6:00 por rodada. O seletor mostra o valor fixo nas outras missões. Os prêmios em XP são creditados ao vencer a operação. Configurações e XP ficam no armazenamento local do navegador, separados por origem. Uma partida em andamento não é salva ao recarregar a página.

| Nº | Operação | Tempo | Condição de vitória | XP |
|---|---|---|---|---:|
| 01 | Miragem Clássica | Ajustável | MR12. Vence quem chegar a 13. Troca de lados após 12, com reinício financeiro. É possível empatar em 12 a 12. C4 de 45 s. | 2.400 |
| 02 | Invasão ao Palácio | 0:50 | A C4 começa armada em A. CT desarma, TR impede o desarme. | 1.400 |
| 03 | Protocolo Silêncio | Ajustável | Elimine o outro esquadrão ao entardecer com USP-S, MP5-SD e M4A1-S. Três alertas de disparos sem supressor causam derrota. | 1.700 |
| 04 | Duelo de Snipers | Ajustável | Controle o Meio com AWP, SSG 08 e faca. A barreira central alta é removida. | 1.600 |
| 05 | Resgate sob Fogo | 4:00 | CT leva as duas maletas dos Apartamentos à Base CT. Cada agente leva uma por vez. TR impede a entrega. | 2.100 |
| 06 | Cerco ao Bombsite B | Ajustável por onda | Cinco ondas com reforços crescentes e compras nos intervalos. TR captura B acumulando 8 s sem oposição ou eliminando a defesa. Vence a maioria das ondas. | 2.900 |
| 07 | Economia de Guerra | 4:00 por rodada | Dez rodadas de demolição a partir de $800. Economize e recupere armas. Vence a equipe com mais rodadas. | 2.300 |
| 08 | Breach & Clear | Ajustável | Elimine os rivais no setor do Mercado e dos Apartamentos. As primárias são SMGs e escopetas. | 1.750 |
| 09 | Alvo de Alto Valor | 4:30 | CT neutraliza o comandante blindado. Quatro escoltas TR protegem o VIP até a extração ou o fim do tempo. | 2.600 |
| 10 | Inferno Total | 15:00 | 6 × 6, IA Global, retorno em 4 s, recompensas por abate em dobro, compra em todo o mapa e fumaça ampliada. Vence quem somar mais abates. | 4.000 |

Nas operações 03, 04 e 08, o tempo esgotado favorece a maior soma de vida restante, com prioridade CT em igualdade exata. Nas operações 01 e 07, plantar a C4 suspende o relógio da rodada e inicia a contagem da bomba. Em todas as modalidades você pode escolher a facção inicial.

## Comandos

| Entrada | Ação |
|---|---|
| W A S D, mouse | Deslocar e mirar |
| Shift, Ctrl, Espaço | Caminhar em silêncio, agachar, pular |
| Mouse 1 | Atirar, atacar ou lançar o utilitário selecionado |
| Mouse 2 | Zoom, modo de rajada da Glock ou supressor da USP-S |
| R, F, G | Recarregar, inspecionar, largar ou entregar a um aliado próximo na mira |
| 1, 2, 3 | Primária, secundária e faca |
| 4 | Selecionar granada e percorrer as disponíveis |
| Q, Z, X, C, V | Flash, HE, fumaça, fogo e isca |
| 5, 6, M | Zeus x27, erguer ou baixar escudo, aplicar Medi-Shot |
| E | Recolher arma ou maleta. Mantenha pressionado e fique parado para plantar ou desarmar |
| B | Loja. A simulação local pausa durante a compra |
| Tab | Manter o placar aberto |
| Esc ou P | Pausa e configurações |
| Clique após morrer | Alternar entre aliados vivos |
| Setas, H | Girar a câmera e disparar se a captura do mouse não estiver disponível |

## Mapa, loja e decisões táticas

Alcázar é um mapa original de três rotas. A oeste, a Rampa A e o Palácio chegam ao setor da Varanda e da Cabine. No centro, use a Janela, o Duto e o Conector. A leste, a Passarela e o Mercado contornam B. A segunda maleta está no andar superior dos Apartamentos. Suba pela rampa lateral e atravesse a abertura entre os painéis. Vidros, grades e portas podem ser destruídos e voltam na próxima rodada.

A compra convencional fica aberta por 22 s perto do ponto de partida. O catálogo tem 8 pistolas, 6 SMGs, 4 escopetas, 2 metralhadoras, 11 rifles e armas de precisão, faca, 6 equipamentos e 5 tipos de granada. O incendiário depende da equipe. O catálogo visível varia com a missão e a facção. Um escudo erguido absorve tiros frontais e impede atirar. O Medi-Shot recupera até 50 PV em missões especiais.

O limite é $16.000. Uma vitória de rodada paga $3.300. Derrotas consecutivas pagam $1.400, $1.900, $2.400, $2.900 e $3.400. Plantar ou desarmar rende $400 ao responsável. Se TR plantar e perder, cada atacante recebe $800 adicionais. O plantio leva 3 s. O kit de $400 reduz o desarme de 10 para 5 s. O valor de abate depende da arma e vai de zero para o Zeus a $1.500 para a faca.

## Renderização e manutenção

A configuração inicial é **Leve, 75%**. O HUD mantém a resolução da janela. Os perfis Médio, Alto e Ultra ativam materiais PBR, pós-processamento e sombras de maior resolução. Ultra acrescenta oclusão por profundidade. Leve usa iluminação simplificada e fumaça analítica. No Alto e Ultra o áudio espacial usa HRTF. Em todos os perfis os tiros abrem frestas na fumaça, a HE produz uma abertura maior e a fumaça extingue fogo.

60 FPS é uma meta. A taxa real depende da GPU, do navegador, da resolução e da quantidade de efeitos. Use o contador de FPS para comparar a mesma cena. Se a máquina tiver uma GPU dedicada, teste Alto a 100% e compare com 75%. Para ajustar a aparência, abra **Configurações** e altere a mira, sensibilidade, som e um dos cinco acabamentos de arma. Os acabamentos são cosméticos.

| Diretório ou arquivo | Responsabilidade |
|---|---|
| `src/main.js` | Entrada, ciclo de quadros, pausa, encerramento e câmera do menu |
| `src/core/` | Estado compartilhado, carregamento do Three.js, renderização, entrada, física e reservas de efeitos |
| `src/config/` | Preferências e economia |
| `src/maps/` | Construção, sinalização, visibilidade e colisores |
| `src/entities/` | Jogador, navegação, decisões e animações |
| `src/weapons/` | Catálogo, disparos, armas em primeira pessoa e acabamentos |
| `src/missions/` | Carrossel, regras das operações e transições de rodada |
| `src/ui/` e `styles/` | HUD, radar, loja e telas |
| `src/audio/` | Síntese dos efeitos e reprodução espacial |
| `assets/` | Cartões renderizados do mapa, áudio, fontes e espaço para modelos futuros |
| `vendor/` | Distribuição local do Three.js e três complementos |

Modelos e texturas do cenário são criados por código. As falas do rádio foram sintetizadas e estão incluídas em MP3. A licença do Three.js fica em `vendor/LICENSE`. As licenças das famílias Barlow, Barlow Condensed e IBM Plex Mono acompanham os arquivos em `assets/fonts/`.


## Medição de referência

Um ensaio curto comparou o HTML recuperado da v2 e os módulos da v3 em Chromium sem interface, usando WebGL2 com renderização por software SwiftShader. A janela media 960 × 540, com escala de 75%, densidade de um pixel físico por pixel CSS, resolução interna de 720 × 405 e perfil Leve. O teste utilizou a Base CT, uma M4A4 e equipes de cinco agentes.

| Cena | v2 | v3 |
|---|---:|---:|
| Base CT com leve giro da câmera | 53,7 FPS | 60,1 FPS |
| Movimento e disparos | 46,4 FPS | 51,9 FPS |
| Fumaça e recarga | 54,5 FPS | 52,6 FPS |

A primeira linha mede 90 renderizações sincronizadas com leitura de um pixel após o aquecimento. As outras medem janelas de 58 e 50 quadros com `requestAnimationFrame` e dois passos de simulação de 1/120 s por quadro. O primeiro cenário mede o custo de desenho, os demais incluem a simulação. Há variação entre execuções. A cena de fumaça teve uma pequena queda. O teste não demonstra 60 FPS sustentados, nem antecipa a taxa em uma GPU dedicada ou na qualidade Ultra.

Para uma verificação rápida após publicar, abra as missões 02 e 10. Confira a C4 de 50 s em A na primeira e os 12 agentes no placar da segunda. Compre uma arma pelo B, teste F, largue-a com G e recolha com E. Use P para voltar ao menu e confirme que os cartões e as configurações continuam acessíveis.

