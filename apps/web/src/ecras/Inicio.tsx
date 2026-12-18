import {
  faCircleQuestion,
  faDoorOpen,
  faGlobe,
  faMobileScreen,
  faRightFromBracket,
  faRightToBracket,
  faRotateRight,
  faUser,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoInstalar } from '../componentes/BotaoInstalar.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { FundoImagem } from '../componentes/FundoImagem.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { Presenca } from '../componentes/Presenca.tsx'
import { Rodape } from '../componentes/Rodape.tsx'
import { SeletorTema } from '../componentes/SeletorTema.tsx'
import type { UtilizadorSessao } from '../lib/auth.ts'
import { ComoJogar } from './ComoJogar.tsx'

interface Props {
  utilizador: UtilizadorSessao | null
  podeContinuar: boolean
  salaGuardada: string | null
  aoNovaPartida: () => void
  aoContinuar: () => void
  aoCriarSala: () => void
  aoEntrarComCodigo: () => void
  aoVoltarASala: () => void
  aoEntrarConta: () => void
  aoSairConta: () => void
}

export function Inicio({
  utilizador,
  podeContinuar,
  salaGuardada,
  aoNovaPartida,
  aoContinuar,
  aoCriarSala,
  aoEntrarComCodigo,
  aoVoltarASala,
  aoEntrarConta,
  aoSairConta,
}: Props) {
  const [regras, setRegras] = useState(false)
  const temConta = utilizador !== null && !utilizador.isAnonymous

  return (
    <main className="relative flex min-h-dvh flex-col items-center gap-7 p-4 pb-24 sm:justify-center sm:gap-10 sm:p-6 sm:pb-24">
      <FundoImagem />
      {/* No telemóvel a barra fica no topo, em linha; a partir de sm passa para o canto. */}
      <div className="vidro flex animate-entrar items-center gap-1 self-stretch rounded-2xl p-1.5 sm:absolute sm:top-4 sm:right-4 sm:gap-2 sm:self-auto">
        {temConta ? (
          <>
            <span
              className="mr-auto flex min-w-0 items-center gap-2 rounded-full border border-breu-700 px-3 py-1.5 text-breu-100 text-sm sm:mr-0"
              data-testid="utilizador"
            >
              <FontAwesomeIcon icon={faUser} className="text-ouro-400" />
              <span className="truncate">{utilizador.name}</span>
            </span>
            <Botao
              variante="fantasma"
              tamanho="sm"
              icone={faRightFromBracket}
              onClick={aoSairConta}
            >
              Sair
            </Botao>
          </>
        ) : (
          <Botao
            variante="fantasma"
            tamanho="sm"
            icone={faRightToBracket}
            onClick={aoEntrarConta}
            className="mr-auto sm:mr-0"
          >
            Entrar
          </Botao>
        )}
        <SeletorTema />
        <BotaoSom />
      </div>

      <div className="mt-4 animate-surgir sm:mt-0">
        <Logo sobreImagem />
      </div>
      <p className="texto-sobre-imagem animate-subir text-balance text-center font-medium text-base text-breu-300 [animation-delay:300ms] sm:text-lg">
        O jogo de palavras onde mentir é permitido…{' '}
        <span className="destaque text-ouro-400">até seres apanhado.</span>
      </p>

      <div className="grid w-full max-w-sm animate-subir grid-cols-[minmax(0,1fr)] gap-4 [animation-delay:450ms] sm:gap-6 md:max-w-3xl md:grid-cols-2">
        <section className="painel vidro filete-ouro flex flex-col items-center gap-3 p-4 sm:p-6">
          <h2 className="flex items-center gap-2 font-display text-tinta uppercase">
            <FontAwesomeIcon icon={faGlobe} className="text-rubi-500" /> Online
          </h2>
          <p className="max-w-64 text-center text-breu-400 text-sm">
            Cada um no seu dispositivo. Cria uma sala e convida pelo link.
          </p>
          <Botao
            tamanho="lg"
            icone={faGlobe}
            onClick={aoCriarSala}
            className="w-full sm:w-auto sm:min-w-64"
          >
            Criar sala
          </Botao>
          <Botao
            variante="secundario"
            icone={faDoorOpen}
            onClick={aoEntrarComCodigo}
            className="w-full sm:w-auto sm:min-w-64"
          >
            Entrar com código
          </Botao>
          {salaGuardada && (
            <Botao variante="fantasma" icone={faRotateRight} onClick={aoVoltarASala}>
              Voltar à sala {salaGuardada}
            </Botao>
          )}
        </section>

        <section className="painel vidro flex flex-col items-center gap-3 p-4 sm:p-6 [animation-delay:120ms]">
          <h2 className="flex items-center gap-2 font-display text-tinta uppercase">
            <FontAwesomeIcon icon={faMobileScreen} className="text-rubi-500" /> Neste dispositivo
          </h2>
          <p className="max-w-64 text-center text-breu-400 text-sm">
            Passem o computador de mão em mão. Não precisa de conta.
          </p>
          <Botao
            tamanho="lg"
            variante="secundario"
            onClick={aoNovaPartida}
            className="w-full sm:w-auto sm:min-w-64"
          >
            Nova partida
          </Botao>
          {podeContinuar && (
            <Botao variante="fantasma" icone={faRotateRight} onClick={aoContinuar}>
              Continuar partida
            </Botao>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Botao variante="fantasma" icone={faCircleQuestion} onClick={() => setRegras(true)}>
          Como jogar
        </Botao>
        <BotaoInstalar />
      </div>

      <Presenca visivel={regras}>
        <ComoJogar aoFechar={() => setRegras(false)} />
      </Presenca>
      <Rodape className="absolute inset-x-0 bottom-0" />
    </main>
  )
}
