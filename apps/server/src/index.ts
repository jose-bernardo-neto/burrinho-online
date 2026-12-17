import { Elysia } from 'elysia'

const porta = Number(process.env.PORT ?? 3000)

const app = new Elysia().get('/api/saude', () => ({ ok: true })).listen(porta)

console.log(`Burrinho Online a correr em http://localhost:${app.server?.port}`)
