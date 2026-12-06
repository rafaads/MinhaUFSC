# MinhaUFSC

Planejador pessoal de grade curricular e horários da **UFSC** (Campus Trindade), desenvolvido com Next.js, TypeScript e Tailwind CSS.

## Funcionalidades

- **Meu Progresso:** visualização das disciplinas obrigatórias e optativas do curso com status (concluída, cursando, planejada, não cursada), filtro rápido por *Cursando*, árvore de pré-requisitos e menu de botão direito para marcar ou desfazer status.
- **Cronograma Semanal:** montagem de horários persistente entre fases, busca global de disciplinas (com alerta de incompatibilidade para disciplinas de outros cursos), gerador automático de plano, sincronização de turmas com o CAGR oficial da UFSC e exportação `.ics` integrada ao Calendário Acadêmico da DAE.
- **Cardápio RU (Trindade):** consulta automática do cardápio de almoço e jantar do dia e da semana direto do site oficial da UFSC.
- **Importação de Histórico:** leitura de histórico escolar em PDF para preencher automaticamente as disciplinas cursadas.

## Como rodar localmente

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`. Em desenvolvimento, o projeto cria automaticamente um banco local PGlite em `.dev-db/`.

## Deploy na Vercel

1. Conecte o repositório na [Vercel](https://vercel.com).
2. Adicione um banco PostgreSQL (ex.: **Neon** pelo Marketplace da Vercel) e configure a variável de ambiente:
   - `NEON_URL` — string de conexão do PostgreSQL.
   - `GEMINI_API_KEY` *(opcional)* — melhora a leitura de PDFs em tabela do Cardápio RU.
3. Faça o deploy.
