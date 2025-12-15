/**
 * Shared Gemini API Utilities
 * Used by edge functions that call Gemini API
 */

/**
 * Call Gemini API with configurable parameters
 *
 * @param apiKey - Google API key
 * @param systemPrompt - System instruction for the model
 * @param userPrompt - User prompt/content
 * @param model - Model name (default: 'gemini-2.5-pro')
 * @param temperature - Temperature for generation (default: 0.75)
 * @param maxTokens - Max output tokens (default: 3000)
 * @returns Generated text content
 */
export async function callGemini(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
    model: string = 'gemini-2.5-pro',
    temperature: number = 0.75,
    maxTokens: number = 3000
): Promise<string> {
    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
                system_instruction: {
                    parts: [{ text: systemPrompt }]
                },
                contents: [
                    {
                        parts: [{ text: userPrompt }]
                    }
                ],
                generationConfig: {
                    temperature: temperature,
                    maxOutputTokens: maxTokens
                }
            })
        }
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Gemini API error: ${response.status} - ${error}`)
    }

    const data = await response.json()

    if (!data.candidates || data.candidates.length === 0) {
        throw new Error(`Gemini returned no candidates: ${JSON.stringify(data)}`)
    }

    const candidate = data.candidates[0]
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
        throw new Error(`Gemini candidate has no content: ${JSON.stringify(candidate)}`)
    }

    return candidate.content.parts[0].text
}
