import type { Configuracao as ConfigPartida, EstadoPartida, TemaResumo } from '@burrinho/shared'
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
import { Logo } from '../componentes/Logo.tsx'
import { Mesa } from '../componentes/Mesa.tsx'
import { Modal } from '../componentes/Modal.tsx'
import { Placar } from '../componentes/Placar.tsx'
import { Reacoes } from '../componentes/Reacoes.tsx'
import { Teclado } from '../componentes/Teclado.tsx'
import { criarPartida, obterTemas } from '../lib/api.ts'
import type { Sessao } from '../lib/armazenamento.ts'
import { tocar } from '../lib/sons.ts'
import { ERROS_ACAO } from '../lib/textos.ts'
import { useEntradaJogada } from '../lib/useEntradaJogada.ts'
import { usePartida, useRestante } from '../lib/usePartida.ts'
import { PainelFim, PainelInterrogacao, PainelResultado } from './Paineis.tsx'

interface Props {
  sessao: Sessao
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

export function Jogo({ sessao, aoSair, aoNovaPartida, aoRevanche, aoPartidaPerdida }: Props) {
  const {
    partida,
    ligacao,
    erroFatal,
    ultimoErro,
    desfasamento,
    jogarLetra,
    interrogar,
    responder,
    continuar,
  } = usePartida(sessao)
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
      if (escolher(letra)) tocar('tecla')
    },
    [escolher],
  )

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
      if (p.fase !== 'JOGADA') return

      if (e.key === 'Enter') {
        e.preventDefault()
        confirmar(e.ctrlKey || e.metaKey)
      } else if (e.key === 'Backspace' || e.key === 'Escape') {
        apagar()
      } else if (e.key === '?') {
        if (p.mesa) interrogar()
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
  }, [confirmarSaida, continuar, confirmar, apagar, interrogar, escolherComSom])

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

  return (
    <div className="flex min-h-screen flex-col">
      {avisos}

      <header className="flex items-center justify-between gap-4 border-breu-800 border-b bg-breu-950/60 px-6 py-3 backdrop-blur">
        <Logo tamanho="pequeno" />
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-breu-700 px-3 py-1 font-display text-breu-300 text-xs uppercase">
            Tema: <span className="text-white">{nomeTema}</span>
          </span>
          {ligacao !== 'ligado' && (
            <span className="flex items-center gap-2 rounded-full bg-rubi-900/60 px-3 py-1 font-display text-rubi-300 text-xs uppercase">
              <FontAwesomeIcon icon={faWifi} className="animate-pulse" /> A religar…
            </span>
          )}
          <BotaoSom />
          <Botao
            variante="fantasma"
            tamanho="sm"
            icone={faArrowRightFromBracket}
            onClick={() => setConfirmarSaida(true)}
          >
            Sair
          </Botao>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-6 lg:grid-cols-[1fr_17rem]">
        <main className="flex flex-col items-center gap-7">
          <Placar partida={partida} />

          <section className="painel filete-ouro flex w-full flex-col items-center gap-6 px-6 py-8">
            <h2 className="font-display text-breu-300 text-xl uppercase">
              {emJogada ? (
                <>
                  Vez de <span className="texto-brilho text-3xl text-white">{vez}</span>
                </>
              ) : (
                ' '
              )}
            </h2>
            {emJogada && (
              <Cronometro restante={restante} totalSeg={partida.config.tempoJogadaSeg} />
            )}
            <Mesa
              key={tremer}
              mesa={partida.mesa}
              previa={emJogada ? previa : undefined}
              tremer={tremer > 0}
            />
            <div className="flex flex-wrap justify-center gap-3">
              <Botao
                variante="secundario"
                icone={faMagnifyingGlass}
                atalho="?"
                onClick={interrogar}
                disabled={!emJogada || partida.mesa === ''}
              >
                Interrogar
              </Botao>
              <Botao
                icone={faCheck}
                atalho="Enter"
                onClick={() => confirmar(false)}
                disabled={!emJogada || !previa}
                semSom
              >
                Jogar
              </Botao>
              <Botao
                variante="secundario"
                icone={faLock}
                atalho="Ctrl+Enter"
                onClick={() => confirmar(true)}
                disabled={!emJogada || !previa}
                semSom
              >
                Fechar palavra
              </Botao>
            </div>
          </section>

          <Teclado
            mesa={partida.mesa}
            exigirAcentos={partida.config.exigirAcentos}
            previa={previa}
            desativado={!emJogada}
            aoEscolher={escolherComSom}
            aoApagar={apagar}
          />
        </main>

        <aside className="flex flex-col gap-4">
          <section className="painel filete-ouro p-5">
            <h3 className="mb-3 flex items-center gap-2 font-display text-sm text-white uppercase">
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
            <h3 className="mb-3 font-display text-white uppercase">Regras da sala</h3>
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
            <p className="mt-4 border-breu-800 border-t pt-3 text-breu-400 text-xs">
              Teclas: letras escolhem · <kbd>Enter</kbd> joga · <kbd>Ctrl+Enter</kbd> fecha ·{' '}
              <kbd>?</kbd> interroga · <kbd>Esc</kbd> apaga
            </p>
          </section>
        </aside>
      </div>

      {partida.fase === 'INTERROGACAO' && (
        <PainelInterrogacao
          key={partida.seq}
          partida={partida}
          restante={restante}
          aoResponder={responder}
        />
      )}
      {partida.fase === 'RESULTADO' && (
        <PainelResultado partida={partida} tema={tema} aoContinuar={continuar} />
      )}
      {partida.fase === 'FIM' && (
        <PainelFim
          partida={partida}
          tema={tema}
          aoRevanche={revanche}
          aoNovaPartida={aoNovaPartida}
          aoInicio={aoSair}
          aCriarRevanche={aCriarRevanche}
        />
      )}
      <Reacoes partida={partida} />
      {confirmarSaida && (
        <Modal rotulo="Sair da partida">
          <h2 className="mb-3 font-display text-2xl text-white uppercase">Abandonar a partida?</h2>
          <p className="mb-6 text-breu-300">
            A partida continua no servidor durante algum tempo, mas este dispositivo deixa de a
            retomar.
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
      )}
    </div>
  )
}
