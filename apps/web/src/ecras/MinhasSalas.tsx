import type { ResumoSala } from '@burrinho/shared'
import {
  faArrowLeft,
  faDoorOpen,
  faLayerGroup,
  faPlus,
  faRotateRight,
  faTrashCan,
  faUsers,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useEffect, useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { Modal } from '../componentes/Modal.tsx'
import { Presenca } from '../componentes/Presenca.tsx'
import { Rodape } from '../componentes/Rodape.tsx'
import { ICONES_TEMA, useNomeTema } from '../componentes/TemaDaSala.tsx'
import { encerrarSala, minhasSalas } from '../lib/api.ts'
import { tocar } from '../lib/sons.ts'
import { ERROS_SALA } from '../lib/textos.ts'

interface Props {
  aoVoltar: () => void
  aoEntrar: (codigo: string) => void
  aoCriarSala: () => void
  /** Avisa quando uma sala é encerrada (para esquecer a sala guardada, se for essa). */
  aoEncerrada: (codigo: string) => void
}

const formatoRelativo = new Intl.RelativeTimeFormat('pt-PT', { numeric: 'auto' })

function haQuanto(ms: number): string {
  const min = Math.round((Date.now() - ms) / 60_000)
  if (min < 1) return 'agora mesmo'
  if (min < 60) return formatoRelativo.format(-min, 'minute')
  return formatoRelativo.format(-Math.round(min / 60), 'hour')
}

/** Salas abertas por mim: ver o estado, voltar a entrar ou encerrar à mão. */
export function MinhasSalas({ aoVoltar, aoEntrar, aoCriarSala, aoEncerrada }: Props) {
  const [salas, setSalas] = useState<ResumoSala[] | null>(null)
  const [maximo, setMaximo] = useState(0)
  const [erro, setErro] = useState('')
  const [aEncerrar, setAEncerrar] = useState<ResumoSala | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    setErro('')
    try {
      const r = await minhasSalas()
      if (!r.ok) {
        setErro('Precisas de entrar na tua conta para ver as tuas salas.')
        setSalas([])
        return
      }
      setSalas(r.salas)
      setMaximo(r.maximo)
    } catch {
      setErro('Não foi possível carregar as salas. Tenta outra vez.')
      setSalas((s) => s ?? [])
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const confirmarEncerrar = async () => {
    if (!aEncerrar) return
    setOcupado(true)
    try {
      const r = await encerrarSala(aEncerrar.codigo)
      // Se já não existia, o resultado para quem vê é o mesmo: sai da lista.
      if (!r.ok && r.erro !== 'SALA_INEXISTENTE') {
        tocar('erro')
        setErro(r.erro ? ERROS_SALA[r.erro] : 'Não foi possível encerrar a sala.')
      } else {
        tocar('clique')
        aoEncerrada(aEncerrar.codigo)
        setSalas((s) => s?.filter((x) => x.codigo !== aEncerrar.codigo) ?? null)
      }
    } catch {
      setErro('Não foi possível encerrar a sala. Tenta outra vez.')
    } finally {
      setOcupado(false)
      setAEncerrar(null)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex items-center justify-between">
        <Botao variante="fantasma" tamanho="sm" icone={faArrowLeft} onClick={aoVoltar}>
          Voltar
        </Botao>
        <Logo tamanho="pequeno" />
        <BotaoSom />
      </header>

      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="texto-brilho font-display text-3xl text-tinta uppercase sm:text-4xl">
          As minhas salas
        </h1>
        {salas && maximo > 0 && (
          <p className="text-breu-400 text-sm">
            {salas.length} de {maximo} salas abertas · fecham sozinhas após 6 horas sem atividade
          </p>
        )}
      </div>

      {erro && (
        <p role="alert" className="animate-tremer text-center text-rubi-300">
          {erro}
        </p>
      )}

      {salas === null ? (
        <p className="text-center text-breu-400">A carregar…</p>
      ) : salas.length === 0 ? (
        <section className="painel flex animate-subir flex-col items-center gap-4 p-6 text-center">
          <FontAwesomeIcon icon={faDoorOpen} className="text-4xl text-breu-500" />
          <p className="text-breu-300">Não tens nenhuma sala aberta.</p>
          <Botao icone={faPlus} onClick={aoCriarSala}>
            Criar sala
          </Botao>
        </section>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4" data-testid="minhas-salas">
          {salas.map((s) => (
            <CartaoSala
              key={s.codigo}
              sala={s}
              aoEntrar={() => aoEntrar(s.codigo)}
              aoEncerrar={() => setAEncerrar(s)}
            />
          ))}
        </ul>
      )}

      {salas && salas.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          <Botao variante="fantasma" tamanho="sm" icone={faRotateRight} onClick={carregar}>
            Atualizar
          </Botao>
          {salas.length < maximo && (
            <Botao variante="fantasma" tamanho="sm" icone={faPlus} onClick={aoCriarSala}>
              Nova sala
            </Botao>
          )}
        </div>
      )}

      <Presenca visivel={aEncerrar !== null}>
        <Modal rotulo="Encerrar sala" largura="max-w-md">
          <h2 className="mb-2 font-display text-2xl text-tinta uppercase">Encerrar a sala?</h2>
          <p className="mb-6 text-breu-300">
            A sala <strong className="text-tinta">{aEncerrar?.codigo}</strong> fecha para todos
            {aEncerrar?.estado === 'JOGO' ? ' e a partida em curso termina' : ''}. Não dá para
            desfazer.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Botao variante="fantasma" onClick={() => setAEncerrar(null)} disabled={ocupado}>
              Cancelar
            </Botao>
            <Botao icone={faTrashCan} onClick={confirmarEncerrar} disabled={ocupado}>
              {ocupado ? 'A encerrar…' : 'Encerrar'}
            </Botao>
          </div>
        </Modal>
      </Presenca>

      <Rodape className="mt-auto" />
    </main>
  )
}

function CartaoSala({
  sala,
  aoEntrar,
  aoEncerrar,
}: {
  sala: ResumoSala
  aoEntrar: () => void
  aoEncerrar: () => void
}) {
  const nomeTema = useNomeTema(sala.regras.tema)
  const ligados = sala.jogadores.filter((j) => j.ligado).length
  const emJogo = sala.estado === 'JOGO'
  return (
    <li className="painel flex animate-subir flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-rubi-500 text-sobre-primaria text-xl">
          <FontAwesomeIcon icon={ICONES_TEMA[sala.regras.tema] ?? faLayerGroup} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-tinta text-xl tracking-[0.2em]">{sala.codigo}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-semibold text-xs ${
                emJogo ? 'bg-emerald-500/15 text-emerald-500' : 'bg-ouro-400/15 text-ouro-400'
              }`}
            >
              {emJogo ? 'Em jogo' : 'À espera'}
            </span>
          </div>
          <span className="truncate text-breu-300 text-sm">
            {nomeTema || '…'} · {sala.regras.tempoJogadaSeg}s por jogada
          </span>
          <span className="flex items-center gap-2 text-breu-400 text-xs">
            <FontAwesomeIcon icon={faUsers} />
            {sala.jogadores.map((j) => j.iniciais).join(', ')} · {ligados} ligado(s) ·{' '}
            {haQuanto(sala.atividade)}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Botao tamanho="sm" icone={faDoorOpen} onClick={aoEntrar}>
          Entrar
        </Botao>
        <Botao
          tamanho="sm"
          variante="fantasma"
          icone={faTrashCan}
          onClick={aoEncerrar}
          aria-label={`Encerrar a sala ${sala.codigo}`}
        >
          Encerrar
        </Botao>
      </div>
    </li>
  )
}
