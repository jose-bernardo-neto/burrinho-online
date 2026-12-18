import fundo from '../assets/fundo-inicio.webp'

/**
 * Imagem de fundo (cubos azuis) fixa atrás do ecrã, com um véu na cor do tema.
 * `suave`: véu mais forte, para ecrãs com muito conteúdo (o jogo).
 */
export function FundoImagem({ suave = false }: { suave?: boolean }) {
  return (
    <div className={`fundo-inicio animate-desvanecer ${suave ? 'suave' : ''}`} aria-hidden>
      <img src={fundo} alt="" decoding="async" />
    </div>
  )
}
