# Natal dos Devesas

Amigo secreto da família. Projeto independente (React + Vite + Tailwind 4 + shadcn/ui). Usa só o projeto Supabase compartilhado, com tabelas e funções `natal_*` e sem Supabase Auth.

- `/natal/admin`: organizador (usuário + senha guardados com hash na tabela `natal_admin`).
- `/natal/a/<nome>-<3 dígitos>`: link pessoal do participante; no primeiro acesso ele cria a senha.
- Banco: `supabase/natal.sql` (o hash do admin não está no arquivo).
- Dev: `npm install && npm run dev`. Deploy: projeto próprio na Vercel (Vite, `vercel.json` incluso).
