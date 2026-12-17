import { faCircleQuestion, faPlay, faRotateRight } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { ComoJogar } from './ComoJogar.tsx'

interface Props {
  podeContinuar: boolean
  aoNovaPartida: () => void
  aoContinuar: () => void
}

export function Inicio({ podeContinuar, aoNovaPartida, aoContinuar }: Props) {
  const [regras, setRegras] = useState(false)

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-10 p-6">
      <div className="absolute top-4 right-4">
        <BotaoSom />
      </div>

      <Logo />
      <p className="animate-subir text-center text-breu-300 text-lg [animation-delay:300ms]">
        O jogo de palavras onde o bluff é permitido…{' '}
        <span className="text-ouro-400">até seres apanhado.</span>
      </p>

      <div className="flex animate-subir flex-col items-center gap-4 [animation-delay:450ms]">
        <Botao tamanho="lg" icone={faPlay} onClick={aoNovaPartida} className="min-w-72">
          Nova partida
        </Botao>
        {podeContinuar && (
          <Botao
            variante="secundario"
            icone={faRotateRight}
            onClick={aoContinuar}
            className="min-w-72"
          >
            Continuar partida
          </Botao>
        )}
        <Botao variante="fantasma" icone={faCircleQuestion} onClick={() => setRegras(true)}>
          Como jogar
        </Botao>
      </div>

      {regras && <ComoJogar aoFechar={() => setRegras(false)} />}
    </main>
  )
}
