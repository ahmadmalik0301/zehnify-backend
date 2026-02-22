require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function testGemini() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        console.error('Error: GEMINI_API_KEY not found in .env');
        return;
    }

    console.log(`Testing Gemini API with key: ${apiKey.substring(0, 5)}...`);

    try {
        const genAI = new GoogleGenerativeAI(apiKey);

        // List models via REST to check permissions
        console.log('Checking available models via REST API...');
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
        const data = await response.json();

        if (data.error) {
            console.error('API Error:', JSON.stringify(data.error, null, 2));
        } else if (data.models) {
            console.log('Available models:', data.models.map(m => m.name));

            // Try one of the available models if any
            if (data.models.length > 0) {
                const modelName = data.models[0].name.replace('models/', '');
                console.log(`\nTyping to generate content with available model: ${modelName}...`);
                const model = genAI.getGenerativeModel({ model: modelName });
                try {
                    const result = await model.generateContent('Hello');
                    console.log(`Success with ${modelName}!`);
                } catch (e) {
                    console.error(`Failed with ${modelName}:`, e.message);
                }
            } else {
                console.log('No models found for this API key.');
            }
        } else {
            console.log('Unexpected response:', data);
        }

    } catch (error) {
        console.error('Gemini API Error:', error.message);
        if (error.response) {
            console.error('Error details:', JSON.stringify(error.response, null, 2));
        }
    }
}

testGemini();
