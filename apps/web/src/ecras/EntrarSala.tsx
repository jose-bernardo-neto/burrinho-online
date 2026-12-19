import type { RespostaSala } from '@burrinho/shared'
import { faArrowLeft, faDoorOpen, faUsers } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type FormEvent, useEffect, useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { Rodape } from '../componentes/Rodape.tsx'
import { TemaDaSala } from '../componentes/TemaDaSala.tsx'
import { entrarNaSala, verSala } from '../lib/api.ts'
import { garantirSessao } from '../lib/auth.ts'
import { tocar } from '../lib/sons.ts'
import { ERROS_SALA } from '../lib/textos.ts'

interface Props {
  codigoInicial?: string
  aoVoltar: () => void
  aoEntrou: (codigo: string) => void
}

const limparCodigo = (texto: string) =>
  texto
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)

const CLASSE_CAMPO =
  'h-14 w-full rounded-xl border-2 border-breu-600 bg-breu-950 px-4 text-center font-display text-2xl tracking-[0.3em] uppercase placeholder:font-corpo placeholder:text-base placeholder:tracking-normal placeholder:normal-case focus:border-rubi-500 focus:outline-none'

/** Entrar numa sala online pelo código (ou pelo link /s/CODIGO), com ou sem conta. */
export function EntrarSala({ codigoInicial = '', aoVoltar, aoEntrou }: Props) {
  const [codigo, setCodigo] = useState(limparCodigo(codigoInicial))
  const [iniciais, setIniciais] = useState('')
  const [vista, setVista] = useState<RespostaSala | null>(null)
  const [erro, setErro] = useState('')
  const [aEnviar, setAEnviar] = useState(false)

  useEffect(() => {
    setVista(null)
    if (codigo.length !== 6) return
    let ativo = true
    verSala(codigo)
      .then((r) => ativo && setVista(r))
      .catch(() => ativo && setErro('Não foi possível ver a sala.'))
    return () => {
      ativo = false
    }
  }, [codigo])

  const sala = vista?.ok ? vista.sala : null
  const jaEstou = vista?.ok && vista.eu !== null

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    if (jaEstou && sala) return aoEntrou(sala.codigo)
    setAEnviar(true)
    try {
      if (!(await garantirSessao())) throw new Error('sessão')
      const r = await entrarNaSala(codigo, iniciais)
      if (!r.ok) {
        tocar('erro')
        setErro(ERROS_SALA[r.erro])
        return
      }
      tocar('iniciar')
      aoEntrou(r.sala.codigo)
    } catch {
      tocar('erro')
      setErro('Não foi possível entrar. Tenta outra vez.')
    } finally {
      setAEnviar(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 p-4 sm:p-6">
      <header className="flex items-center justify-between">
        <Botao variante="fantasma" tamanho="sm" icone={faArrowLeft} onClick={aoVoltar}>
          Voltar
        </Botao>
        <Logo tamanho="pequeno" />
        <BotaoSom />
      </header>

      <h1 className="texto-brilho text-center font-display text-3xl text-tinta uppercase sm:text-4xl">
        Entrar numa sala
      </h1>

      <form
        onSubmit={entrar}
        className="painel filete-ouro flex animate-subir flex-col gap-4 p-4 sm:p-6"
      >
        <label className="flex flex-col gap-2">
          <span className="text-breu-300 text-sm">Código da sala</span>
          <input
            value={codigo}
            onChange={(e) => setCodigo(limparCodigo(e.target.value))}
            placeholder="Ex.: K7QX2P"
            aria-label="Código da sala"
            autoComplete="off"
            className={CLASSE_CAMPO}
          />
        </label>

        {vista && !vista.ok && <p className="text-rubi-300">{ERROS_SALA[vista.erro]}</p>}
        {sala && <TemaDaSala regras={sala.regras} />}
        {sala && (
          <div className="flex items-center gap-3 rounded-xl bg-breu-800/70 px-4 py-3 text-breu-100">
            <FontAwesomeIcon icon={faUsers} className="text-ouro-400" />
            <span>
              Sala de <strong>{sala.jogadores.find((j) => j.anfitriao)?.iniciais}</strong> ·{' '}
              {sala.jogadores.length} jogador(es) ·{' '}
              {sala.estado === 'JOGO' ? 'já começou' : 'à espera'}
            </span>
          </div>
        )}

        {!jaEstou && (
          <label className="flex flex-col gap-2">
            <span className="text-breu-300 text-sm">As tuas iniciais</span>
            <input
              value={iniciais}
              onChange={(e) => setIniciais(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())}
              maxLength={3}
              placeholder="Ex.: JN"
              aria-label="As tuas iniciais"
              className={CLASSE_CAMPO}
            />
          </label>
        )}

        {erro && (
          <p role="alert" className="animate-tremer text-rubi-300">
            {erro}
          </p>
        )}

        <Botao
          type="submit"
          icone={faDoorOpen}
          semSom
          disabled={
            aEnviar || !sala || (!jaEstou && (sala.estado === 'JOGO' || iniciais.length < 2))
          }
        >
          {aEnviar ? 'A entrar…' : jaEstou ? 'Voltar à sala' : 'Entrar'}
        </Botao>
        <p className="text-center text-breu-400 text-xs">
          Não precisas de conta para entrar como convidado.
        </p>
      </form>
      <Rodape className="mt-auto" />
    </main>
  )
}
