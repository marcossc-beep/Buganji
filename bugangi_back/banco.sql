-- ==========================================================
-- 1. LIMPEZA (CUIDADO: APAGA DADOS ANTIGOS)
-- ==========================================================
DROP TABLE IF EXISTS submissions CASCADE;
DROP TABLE IF EXISTS user_progress CASCADE;
DROP TABLE IF EXISTS challenges CASCADE;
DROP TABLE IF EXISTS skills CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ==========================================================
-- 2. CRIAÇÃO DAS TABELAS
-- ==========================================================

-- Tabela de Usuários
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'user', -- 'user' ou 'admin'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de Skills
CREATE TABLE skills (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    slug VARCHAR(50) NOT NULL UNIQUE
);

-- Tabela de Progresso (Nível atual do usuário)
CREATE TABLE user_progress (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id INT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    current_level INT DEFAULT 0,
    UNIQUE(user_id, skill_id)
);

-- Tabela de Desafios (Descrições)
CREATE TABLE challenges (
    id SERIAL PRIMARY KEY,
    skill_id INT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    level_required INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL
);

-- Tabela de Submissões (Envios para Code Review)
CREATE TABLE submissions (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id INT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    level INT NOT NULL,
    repo_url TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================================
-- 3. DADOS INICIAIS (INSERTS)
-- ==========================================================

-- Inserir Skills
INSERT INTO skills (name, slug) VALUES 
('JavaScript', 'javascript'), 
('CSS', 'css'), 
('HTML', 'html'), 
('SQL', 'sql'), 
('Node.js', 'nodejs');

-- Inserir Desafios Detalhados de JavaScript (Níveis 1 a 5)
INSERT INTO challenges (skill_id, level_required, title, description) VALUES 
-- Nível 1
((SELECT id FROM skills WHERE slug='javascript'), 1, 'Fundamentos do DOM', 
'Crie uma página com Input e Botão. 
1. Ao clicar, pegue o valor com document.getElementById.
2. Exiba em um alert e no console.log.
3. Use setTimeout para limpar o input após 3 segundos.
4. Explique no README a diferença entre var, let e const.'),

-- Nível 2
((SELECT id FROM skills WHERE slug='javascript'), 2, 'Lógica e Funções', 
'Crie uma Calculadora Simples.
1. Crie funções que recebem parâmetros e usam return.
2. Use Switch Case para a operação selecionada.
3. Valide os dados com If/Else e operadores lógicos (&&, ||).'),

-- Nível 3
((SELECT id FROM skills WHERE slug='javascript'), 3, 'Loops e Validação', 
'Sistema de Cadastro de Usuários.
1. Tenha um array de objetos com usuários pré-cadastrados.
2. Crie uma função que percorre o array (forEach ou for...of).
3. Verifique se o email digitado já existe. Se não, adicione ao array (push).'),

-- Nível 4
((SELECT id FROM skills WHERE slug='javascript'), 4, 'Fetch API e Async/Await', 
'Integração com API (Gemini ou similar).
1. Crie uma tela que envia um prompt para uma IA via POST.
2. Use async/await e trate erros com try/catch.
3. Exiba a resposta na tela manipulando o DOM (innerHTML).
4. Oculte a chave de API (explique como faria isso num env).'),

-- Nível 5
((SELECT id FROM skills WHERE slug='javascript'), 5, 'Algoritmos e Estruturas', 
'Estruturas de Dados Manuais.
1. Implemente uma classe Pilha (Stack) e Fila (Queue) sem usar métodos prontos de array se possível.
2. Crie um algoritmo de busca binária.
3. Documente a complexidade do algoritmo.');