/** Assinatura no fundo dos ecrãs de menu. */
export function Rodape({ className = '' }: { className?: string }) {
  return (
    <footer className={`py-6 text-center text-breu-400 text-sm ${className}`}>
      Desenvolvido por <span className="font-semibold text-tinta">Um Programador Qualquer</span>
    </footer>
  )
}
