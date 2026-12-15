# Cofrin

App de finanças pessoais (PWA), em React + Vite. Os dados ficam no Supabase, cada pessoa com o próprio login.
Funciona sem internet: as alterações ficam numa fila no aparelho e sobem quando a conexão volta.

## Configurar o Supabase (uma vez)
1. Em https://supabase.com crie um projeto (região São Paulo).
2. **SQL Editor** → cole o conteúdo de `supabase/schema.sql` → **Run**. Isso cria as tabelas e as regras de acesso (RLS).
3. **Authentication → Sign In / Providers → Email**: deixe ativado.
4. (Opcional, exige SMTP próprio) **Authentication → Emails → Magic Link**: acrescente `Seu código: {{ .Token }}`.
   Sem isso o e-mail traz só o link. O código é o que funciona no app instalado no iPhone (o link abre no Safari, fora do app).
5. **Authentication → URL Configuration**: em *Site URL* coloque `https://SEU-USUARIO.github.io/financas/`
   e em *Redirect URLs* adicione também `http://localhost:5173/`.
6. Depois de criar a sua conta pelo app, se ninguém mais for usar: **Authentication → Sign In / Providers**
   → desative *Allow new users to sign up*. Assim ninguém cria conta no seu projeto.

O envio de e-mail do Supabase gratuito tem limite baixo (poucos por hora). Para mais, configure um SMTP próprio em Authentication → Emails.

## Rodar no computador
```
npm install
copy .env.example .env.local   (e preencha com Project URL e anon key)
npm run dev
```
`npm test` roda os testes. **Nunca** coloque a `service_role`/secret key no app nem no repositório.

## Publicar no GitHub Pages
1. No repositório: **Settings → Pages → Source: GitHub Actions**.
2. **Settings → Secrets and variables → Actions → aba Variables**: crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. Todo push no `main` testa, compila e publica (`.github/workflows/deploy.yml`).

## Instalar no celular
- **iPhone (Safari):** abra o link → Compartilhar → **Adicionar à Tela de Início**.
- **Android (Chrome):** abra o link → menu ⋮ → **Instalar app**.

## Dados da versão antiga
Ao entrar pela primeira vez num aparelho que usava a versão antiga, o app oferece importar os lançamentos que estavam salvos só nele (o "fin-state" da versão 1).
Backup em arquivo continua em **Categorias → Backup (aceita também backups da versão antiga)**.

## Segurança
- RLS: cada usuário só acessa as próprias linhas; visitante sem login não acessa nada.
- O banco valida os dados (CHECKs) e o app também (`src/lib/model.ts`, `normalizeTx`/`normalizeCategory`): backup malformado não trava mais o app.
- CSP no build: só scripts do próprio site; conexões só com o Supabase. Fontes servidas pelo próprio app (sem Google Fonts).
- Sair da conta apaga a cópia local do aparelho.
- Valores guardados em centavos inteiros (sem erro de arredondamento); parcelas sempre somam o total exato.
- Categoria com lançamentos não pode ser excluída (chave estrangeira no banco).
- "Copiar CSV" neutraliza células que o Excel leria como fórmula.
