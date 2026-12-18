import {
  type Configuracao as ConfigPartida,
  type EstadoPartida,
  jogadorPodeAgir,
  type TemaResumo,
} from '@burrinho/shared'
import {
  faArrowRightFromBracket,
  faBookOpen,
  faCheck,
  faLock,
  faMagnifyingGlass,
  faSpinner,
  faWifi,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAvisos } from '../componentes/Avisos.tsx'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { Cronometro } from '../componentes/Cronometro.tsx'
import { FundoImagem } from '../componentes/FundoImagem.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { Mesa } from '../componentes/Mesa.tsx'
import { Modal } from '../componentes/Modal.tsx'
import { Placar } from '../componentes/Placar.tsx'
import { Presenca } from '../componentes/Presenca.tsx'
import { Reacoes } from '../componentes/Reacoes.tsx'
import { Teclado } from '../componentes/Teclado.tsx'
import { criarPartida, obterTemas } from '../lib/api.ts'
import type { LigacaoJogo, Sessao } from '../lib/armazenamento.ts'
import { tocar } from '../lib/sons.ts'
import { ERROS_ACAO } from '../lib/textos.ts'
import { useEntradaJogada } from '../lib/useEntradaJogada.ts'
import { usePartida, useRestante } from '../lib/usePartida.ts'
import { Lobby } from './Lobby.tsx'
import { PainelFim, PainelInterrogacao, PainelResultado } from './Paineis.tsx'

interface Props {
  alvo: LigacaoJogo
  aoSair: () => void
  aoNovaPartida: () => void
  aoRevanche: (sessao: Sessao, config: ConfigPartida) => void
  aoPartidaPerdida: () => void
}

/** Toca o som certo para cada transição de estado. */
function useSonsDoJogo(partida: EstadoPartida | null) {
  const anterior = useRef<EstadoPartida | null>(null)

  useEffect(() => {
    const antes = anterior.current
    anterior.current = partida
    // O primeiro snapshot (entrar/retomar) não faz barulho.
    if (!antes || !partida || antes.seq === partida.seq) return

    if (partida.fase === 'INTERROGACAO' && antes.fase !== 'INTERROGACAO') {
      tocar('interrogar')
    } else if (partida.fase === 'FIM' && antes.fase !== 'FIM') {
      tocar('eliminado')
      setTimeout(() => tocar('vitoria'), 1300)
    } else if (partida.fase === 'RESULTADO' && antes.fase !== 'RESULTADO') {
      const pen = partida.resultado?.penalizacao
      tocar(pen?.eliminado ? 'eliminado' : pen ? 'penalizacao' : 'sucesso')
    } else if (partida.mesa.length > antes.mesa.length) {
      tocar('letra')
    }
  }, [partida])
}

function ChaveTecla(evento: KeyboardEvent): string | null {
  if (evento.key === ' ' || evento.key === 'Spacebar') return ' '
  if (evento.key.length !== 1) return null
  return evento.key.toLocaleUpperCase('pt-PT')
}

export function Jogo({ alvo, aoSair, aoNovaPartida, aoRevanche, aoPartidaPerdida }: Props) {
  const {
    partida,
    sala,
    eu,
    ligacao,
    erroFatal,
    ultimoErro,
    desfasamento,
    jogarLetra,
    interrogar,
    responder,
    continuar,
  } = usePartida(alvo)
  const online = alvo.modo === 'sala'
  /** No modo online só o jogador da vez joga; no local, o dispositivo controla todos. */
  const minhaVez = partida !== null && (!online || jogadorPodeAgir(partida, eu, 'JOGAR_LETRA'))
  const { avisar, elemento: avisos } = useAvisos()

  const [tremer, setTremer] = useState(0)
  const [temas, setTemas] = useState<TemaResumo[]>([])
  const [confirmarSaida, setConfirmarSaida] = useState(false)
  const [aCriarRevanche, setACriarRevanche] = useState(false)

  const restante = useRestante(partida?.prazo ?? null, desfasamento)
  useSonsDoJogo(partida)

  useEffect(() => {
    obterTemas()
      .then(setTemas)
      .catch(() => {})
  }, [])

  const { previa, escolher, confirmar, apagar } = useEntradaJogada(partida, jogarLetra, ultimoErro)

  // O teclado físico lê o estado por ref para não depender de uma nova renderização.
  const partidaRef = useRef(partida)
  partidaRef.current = partida
  const minhaVezRef = useRef(minhaVez)
  minhaVezRef.current = minhaVez

  useEffect(() => {
    if (!ultimoErro || ultimoErro.codigo === 'SEQ_DESATUALIZADO') return
    tocar('erro')
    setTremer((n) => n + 1)
    const mensagem = ERROS_ACAO[ultimoErro.codigo]
    if (mensagem) avisar(mensagem)
  }, [ultimoErro, avisar])

  useEffect(() => {
    if (erroFatal) aoPartidaPerdida()
  }, [erroFatal, aoPartidaPerdida])

  const nomeTema =
    temas.find((t) => t.slug === partida?.config.tema)?.nome ?? partida?.config.tema ?? ''
  const tema = { slug: partida?.config.tema ?? '', nome: nomeTema }

  const escolherComSom = useCallback(
    (letra: string) => {
      if (minhaVezRef.current && escolher(letra)) tocar('tecla')
    },
    [escolher],
  )
  const interrogarSeVez = useCallback(() => {
    if (minhaVezRef.current) interrogar()
  }, [interrogar])

  // Teclado físico.
  useEffect(() => {
    if (confirmarSaida) return
    const aoTeclar = (e: KeyboardEvent) => {
      const p = partidaRef.current
      if (!p || e.target instanceof HTMLInputElement || e.altKey) return

      if (p.fase === 'RESULTADO' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        continuar()
        return
      }
      if (p.fase !== 'JOGADA' || !minhaVezRef.current) return

      if (e.key === 'Enter') {
        e.preventDefault()
        confirmar(e.ctrlKey || e.metaKey)
      } else if (e.key === 'Backspace' || e.key === 'Escape') {
        apagar()
      } else if (e.key === '?') {
        if (p.mesa) interrogarSeVez()
      } else if (!e.ctrlKey && !e.metaKey) {
        const letra = ChaveTecla(e)
        if (letra) {
          e.preventDefault()
          escolherComSom(letra)
        }
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [confirmarSaida, continuar, confirmar, apagar, interrogarSeVez, escolherComSom])

  const revanche = async () => {
    if (!partida) return
    setACriarRevanche(true)
    try {
      const r = await criarPartida(partida.config)
      if (r.ok) {
        tocar('iniciar')
        aoRevanche({ partidaId: r.partidaId, token: r.token }, partida.config)
      } else {
        avisar('Não foi possível criar a revanche.')
      }
    } catch {
      avisar('Não foi possível criar a revanche.')
    } finally {
      setACriarRevanche(false)
    }
  }

  if (online && (sala === null || sala.estado === 'ESPERA')) {
    return (
      <Lobby
        sala={sala}
        eu={eu}
        ligacao={ligacao}
        aoSair={aoSair}
        avisar={avisar}
        avisos={avisos}
      />
    )
  }

  if (!partida) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6">
        <Logo tamanho="pequeno" />
        <p className="flex items-center gap-3 font-display text-breu-300 uppercase">
          <FontAwesomeIcon icon={faSpinner} spin className="text-rubi-500" />A entrar na partida…
        </p>
      </main>
    )
  }

  const vez = partida.jogadores[partida.vez]?.iniciais
  const emJogada = partida.fase === 'JOGADA'
  const podeJogar = emJogada && minhaVez

  return (
    <div className="flex min-h-screen flex-col">
      <FundoImagem suave />
      {avisos}

      <header className="vidro sticky top-0 z-40 flex animate-entrar items-center justify-between gap-2 border-x-0 border-t-0 px-3 py-2 sm:gap-4 sm:px-6 sm:py-3">
        <Logo tamanho="pequeno" soSilhuetaNoTelemovel />
        {/* O tempo da jogada fica aqui, e não na mesa (a interrogação tem o seu no painel). */}
        {emJogada && (
          <div className="animate-entrar">
            <Cronometro compacto restante={restante} totalSeg={partida.config.tempoJogadaSeg} />
          </div>
        )}
        <div className="flex items-center gap-1 sm:gap-3">
          <span className="hidden rounded-full border border-breu-700 px-3 py-1 font-display text-breu-300 text-xs uppercase md:inline">
            Tema: <span className="text-tinta">{nomeTema}</span>
          </span>
          {ligacao !== 'ligado' && (
            <span className="flex items-center gap-2 rounded-full bg-rubi-900/60 px-3 py-1 font-display text-rubi-300 text-xs uppercase">
              <FontAwesomeIcon icon={faWifi} className="animate-pulse" />
              <span className="hidden sm:inline">A religar…</span>
            </span>
          )}
          <BotaoSom />
          <Botao
            variante="fantasma"
            tamanho="sm"
            icone={faArrowRightFromBracket}
            onClick={() => setConfirmarSaida(true)}
            aria-label="Sair"
          >
            <span className="hidden sm:inline">Sair</span>
          </Botao>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-[minmax(0,1fr)] gap-4 p-3 sm:gap-6 sm:p-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <main className="flex min-w-0 flex-col items-center gap-4 sm:gap-7">
          <Placar partida={partida} eu={online ? eu : null} />

          <section className="painel filete-ouro flex w-full flex-col items-center gap-4 px-3 py-5 sm:gap-6 sm:px-6 sm:py-8">
            <h2 className="font-display text-breu-300 text-xl uppercase">
              {emJogada ? (
                online && minhaVez ? (
                  <span className="texto-brilho text-3xl text-ouro-300">É a tua vez!</span>
                ) : (
                  <>
                    Vez de <span className="texto-brilho text-3xl text-tinta">{vez}</span>
                  </>
                )
              ) : (
                ' '
              )}
            </h2>
            <Mesa
              key={tremer}
              mesa={partida.mesa}
              previa={podeJogar ? previa : undefined}
              tremer={tremer > 0}
            />
            {/* Telemóvel: "Jogar" a toda a largura por cima; os outros dois lado a lado. */}
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center sm:gap-3">
              <Botao
                variante="secundario"
                icone={faMagnifyingGlass}
                className="max-sm:px-3 max-sm:text-sm"
                atalho="?"
                onClick={interrogarSeVez}
                disabled={!podeJogar || partida.mesa === ''}
              >
                Interrogar
              </Botao>
              <Botao
                icone={faCheck}
                atalho="Enter"
                onClick={() => confirmar(false)}
                disabled={!podeJogar || !previa}
                semSom
                className="order-first col-span-2 sm:order-none"
              >
                Jogar
              </Botao>
              <Botao
                variante="secundario"
                icone={faLock}
                atalho="Ctrl+Enter"
                aria-label="Fechar palavra"
                className="max-sm:px-3 max-sm:text-sm"
                onClick={() => confirmar(true)}
                disabled={!podeJogar || !previa}
                semSom
              >
                <span className="sm:hidden">Fechar</span>
                <span className="hidden sm:inline">Fechar palavra</span>
              </Botao>
            </div>
          </section>

          <Teclado
            mesa={partida.mesa}
            exigirAcentos={partida.config.exigirAcentos}
            previa={previa}
            desativado={!podeJogar}
            aoEscolher={escolherComSom}
            aoApagar={apagar}
          />
        </main>

        <aside className="flex flex-col gap-4">
          <section className="painel filete-ouro p-5">
            <h3 className="mb-3 flex items-center gap-2 font-display text-sm text-tinta uppercase">
              <FontAwesomeIcon icon={faBookOpen} className="text-rubi-500" />
              Palavras usadas
            </h3>
            {partida.usadas.length === 0 ? (
              <p className="text-breu-400 text-sm">Nenhuma ainda.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {partida.usadas.map((u) => (
                  <li
                    key={u.entradaId}
                    className="animate-pop rounded-md bg-breu-800 px-2 py-1 font-semibold text-sm"
                    title={`por ${partida.jogadores[u.jogador]?.iniciais}`}
                  >
                    {u.palavra}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="painel p-5 text-breu-300 text-sm">
            <h3 className="mb-3 font-display text-tinta uppercase">Regras da sala</h3>
            <ul className="flex flex-col gap-1.5">
              <li>Acentos: {partida.config.exigirAcentos ? 'exigidos' : 'ignorados'}</li>
              <li>Jogada: {partida.config.tempoJogadaSeg}s</li>
              <li>
                Interrogação:{' '}
                {partida.config.tempoInterrogacaoSeg === null
                  ? 'sem limite'
                  : `${partida.config.tempoInterrogacaoSeg}s`}
              </li>
            </ul>
            <p className="mt-4 hidden border-breu-800 border-t pt-3 text-breu-400 text-xs sm:block">
              Teclas: letras escolhem · <kbd>Enter</kbd> joga · <kbd>Ctrl+Enter</kbd> fecha ·{' '}
              <kbd>?</kbd> interroga · <kbd>Esc</kbd> apaga
            </p>
          </section>
        </aside>
      </div>

      <Presenca visivel={partida.fase === 'INTERROGACAO'}>
        <PainelInterrogacao
          key={partida.seq}
          partida={partida}
          restante={restante}
          aoResponder={responder}
          podeResponder={!online || jogadorPodeAgir(partida, eu, 'RESPONDER')}
        />
      </Presenca>
      <Presenca visivel={partida.fase === 'RESULTADO'}>
        <PainelResultado partida={partida} tema={tema} aoContinuar={continuar} />
      </Presenca>
      {partida.fase === 'FIM' && (
        <PainelFim
          partida={partida}
          tema={tema}
          aoRevanche={online ? null : revanche}
          aoNovaPartida={aoNovaPartida}
          aoInicio={aoSair}
          aCriarRevanche={aCriarRevanche}
        />
      )}
      <Reacoes partida={partida} />
      <Presenca visivel={confirmarSaida}>
        <Modal rotulo="Sair da partida">
          <h2 className="mb-3 font-display text-2xl text-tinta uppercase">Abandonar a partida?</h2>
          <p className="mb-6 text-breu-300">
            {online
              ? 'A partida continua para os outros; se o teu tempo esgotar, és penalizado.'
              : 'A partida continua no servidor durante algum tempo, mas este dispositivo deixa de a retomar.'}
          </p>
          <div className="flex justify-end gap-3">
            <Botao variante="fantasma" onClick={() => setConfirmarSaida(false)}>
              Ficar
            </Botao>
            <Botao icone={faArrowRightFromBracket} onClick={aoSair}>
              Sair
            </Botao>
          </div>
        </Modal>
      </Presenca>
    </div>
  )
}
