require('dotenv').config();
const Anthropic = require('@anthropic-ai/sdk').default;

async function testAI() {
    const apiKey = process.env.AI_KEY;
    if (!apiKey) {
        console.error('Error: AI_KEY not found in .env');
        process.exit(1);
    }

    console.log(`Testing Anthropic API with key: ${apiKey.substring(0, 5)}...`);

    try {
        const anthropic = new Anthropic({ apiKey });
        const response = await anthropic.messages.create({
            model: 'claude-haiku-4-5',
            max_tokens: 100,
            messages: [{ role: 'user', content: 'Say hello in one sentence.' }],
        });

        const textBlock = response.content.find(block => block.type === 'text');
        console.log('Response:', textBlock?.text ?? '(no text)');
    } catch (error) {
        console.error('Anthropic API Error:', error.message);
        process.exit(1);
    }
}

testAI();
