import Fastify from 'fastify';
import cors from '@fastify/cors';
import pg from 'pg';

const { Pool } = pg;
const server = Fastify({ logger: true });

// ==========================================================
// 1. CONFIGURAÇÃO DO BANCO (POSTGRES)
// ==========================================================
const pool = new Pool({
    user: 'local',       // Seu usuario
    password: '12345',   // Sua senha
    host: 'localhost',
    port: 5432,
    database: 'buganji'
});

// Configura CORS
server.register(cors, { origin: true });

// ==========================================================
// 2. ROTAS PÚBLICAS (AUTH)
// ==========================================================

// --- CADASTRO ---
server.post('/register', async (request, reply) => {
    const { name, email, password } = request.body;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Verifica duplicidade
        const check = await client.query('SELECT id FROM users WHERE email = $1', [email]);
        if (check.rows.length > 0) {
            await client.query('ROLLBACK');
            return reply.code(400).send({ message: 'Email já cadastrado.' });
        }

        // Cria usuário
        const resUser = await client.query(
            'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email, role',
            [name, email, password]
        );
        const user = resUser.rows[0];

        // Inicializa skills no nível 0
        const resSkills = await client.query('SELECT id FROM skills');
        for (const skill of resSkills.rows) {
            await client.query(
                'INSERT INTO user_progress (user_id, skill_id, current_level) VALUES ($1, $2, 0)',
                [user.id, skill.id]
            );
        }

        await client.query('COMMIT');
        return reply.code(201).send(user);

    } catch (err) {
        await client.query('ROLLBACK');
        server.log.error(err);
        return reply.code(500).send({ message: 'Erro interno.' });
    } finally {
        client.release();
    }
});

// --- LOGIN ---
server.post('/login', async (request, reply) => {
    const { email, password } = request.body;
    try {
        const res = await pool.query(
            'SELECT id, name, email, role FROM users WHERE email = $1 AND password = $2',
            [email, password]
        );

        if (res.rows.length === 0) return reply.code(401).send({ message: 'Credenciais inválidas.' });
        
        return res.rows[0];
    } catch (err) {
        server.log.error(err);
        return reply.code(500).send({ message: 'Erro no servidor' });
    }
});

// ==========================================================
// 3. ROTAS DO USUÁRIO (HOME E DESAFIOS)
// ==========================================================

// --- LISTAR SKILLS DO USUÁRIO ---
server.get('/user/:id/skills', async (request, reply) => {
    const { id } = request.params;
    try {
        const res = await pool.query(`
            SELECT s.name, s.slug, p.current_level 
            FROM user_progress p
            JOIN skills s ON p.skill_id = s.id
            WHERE p.user_id = $1
        `, [id]);
        return res.rows;
    } catch (err) { return reply.code(500).send(err); }
});

// --- STATUS DETALHADO (Para a tela de Desafios) ---
// Retorna o nível atual E se existe submissão pendente/rejeitada
server.get('/user/:id/skills-status', async (request, reply) => {
    const { id } = request.params;
    try {
        const res = await pool.query(`
            SELECT 
                s.slug, 
                p.current_level,
                (SELECT status FROM submissions 
                 WHERE user_id = p.user_id 
                 AND skill_id = p.skill_id 
                 AND level = p.current_level + 1 
                 ORDER BY id DESC LIMIT 1) as last_submission_status
            FROM user_progress p
            JOIN skills s ON p.skill_id = s.id
            WHERE p.user_id = $1
        `, [id]);
        return res.rows;
    } catch (err) { return reply.code(500).send(err); }
});

// --- ENVIAR DESAFIO (Cria Submissão) ---
server.post('/submit-challenge', async (request, reply) => {
    const { userId, skillSlug, level, repoUrl } = request.body;

    try {
        // Pega ID da skill
        const skillRes = await pool.query('SELECT id FROM skills WHERE slug = $1', [skillSlug]);
        if(skillRes.rows.length === 0) return reply.code(400).send({message: 'Skill inválida'});
        const skillId = skillRes.rows[0].id;

        // Verifica se já mandou e está pendente
        const check = await pool.query(
            'SELECT id FROM submissions WHERE user_id = $1 AND skill_id = $2 AND level = $3 AND status = $4',
            [userId, skillId, level, 'pending']
        );
        if (check.rows.length > 0) return reply.code(400).send({ message: 'Já existe envio pendente.' });

        // Salva
        await pool.query(
            'INSERT INTO submissions (user_id, skill_id, level, repo_url) VALUES ($1, $2, $3, $4)',
            [userId, skillId, level, repoUrl]
        );
        return { message: 'Enviado com sucesso' };

    } catch (err) {
        server.log.error(err);
        return reply.code(500).send({ message: 'Erro ao enviar.' });
    }
});

// ==========================================================
// 4. ROTAS DE ADMIN (APROVAÇÃO)
// ==========================================================

// --- LISTAR PENDÊNCIAS ---
server.get('/admin/submissions', async (request, reply) => {
    try {
        const res = await pool.query(`
            SELECT sub.id, u.name as user_name, s.name as skill_name, sub.level, sub.repo_url, sub.created_at
            FROM submissions sub
            JOIN users u ON sub.user_id = u.id
            JOIN skills s ON sub.skill_id = s.id
            WHERE sub.status = 'pending'
            ORDER BY sub.created_at DESC
        `);
        return res.rows;
    } catch (err) { return reply.code(500).send(err); }
});

// --- REVISAR (APROVAR/REJEITAR) ---
server.post('/admin/review', async (request, reply) => {
    const { submissionId, action } = request.body; // 'approve' ou 'reject'
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const status = action === 'approve' ? 'approved' : 'rejected';
        
        // 1. Atualiza status da submissão
        await client.query('UPDATE submissions SET status = $1 WHERE id = $2', [status, submissionId]);

        // 2. Se aprovado, sobe o nível do usuário
        if (action === 'approve') {
            const subRes = await client.query('SELECT user_id, skill_id, level FROM submissions WHERE id = $1', [submissionId]);
            if(subRes.rows.length > 0) {
                const sub = subRes.rows[0];
                await client.query(
                    'UPDATE user_progress SET current_level = $1 WHERE user_id = $2 AND skill_id = $3',
                    [sub.level, sub.user_id, sub.skill_id]
                );
            }
        }

        await client.query('COMMIT');
        return { message: 'Processado com sucesso' };

    } catch (err) {
        await client.query('ROLLBACK');
        server.log.error(err);
        return reply.code(500).send({ message: 'Erro na revisão.' });
    } finally {
        client.release();
    }
});

// ==========================================================
// START
// ==========================================================
const start = async () => {
    try {
        await server.listen({ port: 3000 });
        console.log('🔥 Server Buganji rodando em http://localhost:3000');
    } catch (err) {
        server.log.error(err);
        process.exit(1);
    }
};

start();