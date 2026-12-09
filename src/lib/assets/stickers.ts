// Curated sticker pack — colored Openmoji SVGs (CC BY-SA 4.0, served via
// jsDelivr). Fully keyless and offline-searchable (PT keywords below).

export interface StickerItem {
  id: string
  title: string
  emoji: string
  keywords: string
}

/** [emoji, nome PT, palavras-chave] */
const RAW: Array<[string, string, string]> = [
  ['😂','Rindo alto','rindo risada lol emoção feliz'],
  ['🤣','Rindo no chão','rindo gargalhada emoção'],
  ['😍','Amor nos olhos','amor paixonite coração emoção'],
  ['😎','Óculos escuros','estilo legal cool óculos'],
  ['🤩','Deslumbrado','estrela uau incrível emoção'],
  ['😮','Boca aberta','uau surpresa espanto choque'],
  ['😭','Chorando','choro triste lágrima'],
  ['😅','Suor frio','suor nervoso alivio'],
  ['🥳','Festa','festa comemorar aniversario aniversário'],
  ['😈','Diabinho','diabo travesso malicia'],
  ['🤯','Explosão mental','mente explodindo uau choque'],
  ['🥰','Coraçãozinhos','amor carinho apaixonado'],
  ['😴','Dormindo','sono dormindo zzz tédio'],
  ['🤔','Pensando','pensar duvida hum'],
  ['😜','Língua de fora','brincadeira piscadinha divertido'],
  ['👍','Joinha','curtir like positivo sim aprovado'],
  ['👎','Joinha para baixo','nao negativo ruim descurtir'],
  ['🙌','Mãos para o alto','comemoracao aplauso vitoria'],
  ['👏','Palmas','aplauso palmas bravo'],
  ['🙏','Mãos juntas','obrigado por favor reza'],
  ['💪','Músculo','forca forte academia motivacao'],
  ['🤝','Aperto de mãos','acordo parceria combinado'],
  ['✌️','Paz e amor','paz vitoria dedos'],
  ['👌','Ok','ok perfeito beleza'],
  ['🤙','Me liga','shaka hang loose mao'],
  ['👋','Tchau','ola cumprimento mao adeus'],
  ['👀','Olhos','olhar visto atencao olhos'],
  ['💯','Cem pontos','cem nota perfeito acerto'],
  ['🔥','Fogo','fogo quente viral top'],
  ['✨','Brilhos','brilho magia sparkle estrela'],
  ['💫','Desmaio de estrela','tontura estrelas brilho'],
  ['⭐','Estrela','estrela favorito destaque'],
  ['🌟','Estrela brilhante','estrela brilho gliter destaque'],
  ['💥','Explosão','explosao boom impacto colisao'],
  ['⚡','Raio','raio energia rapido eletrico'],
  ['❤️','Coração','coracao amor like vermelho'],
  ['💙','Coração azul','coracao azul amor'],
  ['💚','Coração verde','coracao verde amor'],
  ['💛','Coração amarelo','coracao amarelo amor'],
  ['💜','Coração roxo','coracao roxo amor'],
  ['🧡','Coração laranja','coracao laranja amor'],
  ['🎉','Confete','festa parabens confete comemorar'],
  ['🎊','Fogos de confete','festa comemoracao confete'],
  ['🎈','Balão','balao festa aniversario'],
  ['🎁','Presente','presente gift caixa'],
  ['🏆','Troféu','trofeu vitoria campeao primeiro'],
  ['🥇','Medalha de ouro','ouro medalha primeiro campeao'],
  ['🎯','Alvo','alvo mira objetivo preciso'],
  ['💎','Diamante','diamante joia premium luxo'],
  ['💰','Dinheiro','dinheiro saco grana lucro'],
  ['📈','Gráfico subindo','grafico subindo crescimento lucro'],
  ['📉','Gráfico caindo','grafico caindo queda perda'],
  ['🚀','Foguete','foguete lancamento espaco subida'],
  ['🛸','Disco voador','ovni disco espaco'],
  ['🌍','Planeta Terra','terra mundo planeta global'],
  ['🌙','Lua','lua noite crescente'],
  ['☀️','Sol','sol dia calor'],
  ['🌈','Arco-íris','arcoiris cores chuva'],
  ['❄️','Floco de neve','neve frio inverno gelo'],
  ['🌊','Onda do mar','onda mar agua praia'],
  ['🍀','Trevo','trevo sorte verde'],
  ['🌸','Flor de cerejeira','flor cereja rosa primavera'],
  ['🌻','Girassol','flor girassol amarelo'],
  ['🌵','Cacto','cacto deserto planta'],
  ['🍎','Maçã','maca fruta vermelha comida'],
  ['🍕','Pizza','pizza comida fatia'],
  ['🍔','Hambúrguer','hamburguer comida lanche'],
  ['🍟','Batata frita','batata frita comida'],
  ['🍿','Pipoca','pipoca cinema filme'],
  ['🍩','Rosquinha','donut rosquinha doce'],
  ['🎂','Bolo','bolo aniversario festa doce'],
  ['☕','Café','cafe xicara manha'],
  ['🍉','Melancia','melancia fruta verao'],
  ['🍓','Morango','morango fruta vermelha'],
  ['🍇','Uvas','uvas fruta'],
  ['⚽','Futebol','futebol bola esporte gol'],
  ['🏀','Basquete','basquete bola esporte cesta'],
  ['🎮','Controle de game','game controle jogo videogame'],
  ['🎧','Fone','fone musica audio ouvir'],
  ['🎤','Microfone','microfone cantar karaokê karaoke'],
  ['🎬','Claquete','claquete cinema filmar acao'],
  ['📷','Câmera','camera foto fotografo'],
  ['📱','Celular','celular telefone smartphone'],
  ['💻','Notebook','notebook computador laptop codigo'],
  ['🖥️','Monitor','monitor tela computador pc'],
  ['💡','Ideia','ideia lampada dica inventar'],
  ['🔔','Sino','sino notificacao alerta toque'],
  ['💬','Balão de fala','fala comentario balao conversa'],
  ['💭','Balão de pensamento','pensamento sonho balao'],
  ['📌','Alfinete','pin alfinete marcar fixar'],
  ['⏰','Alarme','alarme hora despertador tempo'],
  ['⌛','Ampulheta','tempo ampulheta espera'],
  ['➡️','Seta direita','seta direita proximo avancar'],
  ['⬅️','Seta esquerda','seta esquerda voltar anterior'],
  ['⬆️','Seta para cima','seta cima subir'],
  ['⬇️','Seta para baixo','seta baixo descer'],
  ['✅','Verificado','check ok certo verificado sim'],
  ['❌','X vermelho','x errado nao fechar'],
  ['⚠️','Atenção','alerta atencao cuidado aviso'],
  ['❓','Interrogação','pergunta duvida interrogacao'],
  ['❗','Exclamação','exclamacao alerta importante'],
  ['🆗','Botão ok','ok botao'],
  ['🤖','Robô','robo bot ia inteligencia artificial'],
  ['🧠','Cérebro','cerebro inteligencia mente ideia'],
  ['👽','Extraterrestre','alien et extraterrestre espaco'],
  ['👻','Fantasma','fantasma boo assombrocao'],
  ['🦄','Unicórnio','unicornio magia fantasia'],
  ['🐱','Gato','gato felino miau'],
  ['🐶','Cachorro','cachorro cao au au'],
  ['🦁','Leão','leao selvagem rugido'],
  ['🐼','Panda','panda urso fofo'],
  ['🐧','Pinguim','pinguim gelo antartida'],
  ['🦋','Borboleta','borboleta inseto voar'],
  ['🐝','Abelha','abelha mel zumbido'],
]

/** Emoji → Openmoji filename (uppercase hex codepoints, minus FE0F). */
function openmojiFile(emoji: string): string {
  const cps = [...emoji]
    .map(c => (c.codePointAt(0) ?? 0).toString(16).toUpperCase())
    .filter(cp => cp !== 'FE0F')
  return cps.join('-')
}

export function openmojiUrl(emoji: string, size = 128): string {
  return `https://cdn.jsdelivr.net/npm/openmoji@15.0.0/color/svg/${openmojiFile(emoji)}.svg?size=${size}`
}

export const STICKERS: StickerItem[] = RAW.map(([emoji, title, keywords]) => ({
  id: `st-${openmojiFile(emoji)}`,
  title,
  emoji,
  keywords: `${title} ${keywords}`,
}))

export function searchStickers(q: string): StickerItem[] {
  const needle = q.trim().toLowerCase()
  if (!needle) return STICKERS.slice(0, 60)
  const terms = needle.split(/\s+/)
  return STICKERS.filter(s => {
    const hay = s.keywords.toLowerCase()
    return terms.every(t => hay.includes(t))
  }).slice(0, 60)
}
