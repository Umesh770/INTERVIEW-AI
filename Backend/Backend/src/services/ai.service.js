
const { GoogleGenAI } = require("@google/genai");
const { z } = require("zod");
const { zodToJsonSchema } = require("zod-to-json-schema");
const puppeteer = require("puppeteer");

const ai = new GoogleGenAI({
    apiKey: process.env.GOOGLE_GENAI_API_KEY
});

// Interview report response schema
const interviewReportSchema = z.object({
    matchScore: z.number().describe(
        "A score between 0 and 100 indicating how well the candidate's profile matches the job description"
    ),

    technicalQuestions: z.array(
        z.object({
            question: z.string(),
            intention: z.string(),
            answer: z.string()
        })
    ),

    behavioralQuestions: z.array(
        z.object({
            question: z.string(),
            intention: z.string(),
            answer: z.string()
        })
    ),

    skillGaps: z.array(
        z.object({
            skill: z.string(),
            severity: z.enum(["low", "medium", "high"])
        })
    ),

    preparationPlan: z.array(
        z.object({
            day: z.number(),
            focus: z.string(),
            tasks: z.array(z.string())
        })
    ),

    title: z.string()
});

// Wait helper
const sleep = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

// Detect temporary Gemini errors
function isRetryableGeminiError(error) {
    const status = Number(error.status || error.code);

    const message = error.message || "";

    return (
        [500, 502, 503, 504].includes(status) ||
        /\b(500|502|503|504)\b|UNAVAILABLE|high demand/i.test(message)
    );
}

// Generate Gemini content with exponential backoff
async function generateContentWithRetry(config, maxRetries = 3) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await ai.models.generateContent(config);

        } catch (error) {
            const shouldRetry =
                isRetryableGeminiError(error) &&
                attempt < maxRetries;

            if (!shouldRetry) {
                throw error;
            }

            const delay = 2000 * Math.pow(2, attempt);

            console.log(
                `Gemini request failed temporarily. Retry ${attempt + 1}/${maxRetries} after ${delay / 1000} seconds.`
            );

            await sleep(delay);
        }
    }
}

// Generate interview report
async function generateInterviewReport({
    resume,
    selfDescription,
    jobDescription
}) {
    const prompt = `
        Generate an interview report for a candidate with the following details:

        Resume:
        ${resume}

        Self Description:
        ${selfDescription || "Not provided"}

        Job Description:
        ${jobDescription}
    `;

    const response = await generateContentWithRetry({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: zodToJsonSchema(interviewReportSchema)
        }
    });

    if (!response.text) {
        throw new Error("Gemini returned an empty response.");
    }

    const parsedResponse = JSON.parse(response.text);

    // Validate generated response against schema
    return interviewReportSchema.parse(parsedResponse);
}

// Convert HTML to PDF
async function generatePdfFromHtml(htmlContent) {
    const browser = await puppeteer.launch();

    try {
        const page = await browser.newPage();

        await page.setContent(htmlContent, {
            waitUntil: "networkidle0"
        });

        const pdfBuffer = await page.pdf({
            format: "A4",
            margin: {
                top: "20mm",
                bottom: "20mm",
                left: "15mm",
                right: "15mm"
            }
        });

        return pdfBuffer;

    } finally {
        await browser.close();
    }
}

// Generate tailored resume PDF
async function generateResumePdf({
    resume,
    selfDescription,
    jobDescription
}) {
    const resumePdfSchema = z.object({
        html: z.string()
    });

    const prompt = `
        Generate a professional, ATS-friendly resume for a candidate.

        Resume:
        ${resume}

        Self Description:
        ${selfDescription || "Not provided"}

        Job Description:
        ${jobDescription}

        Return a JSON object with a single field named "html".

        Requirements:
        - Tailor the resume to the job description.
        - Highlight relevant skills and experience.
        - Keep the design simple and professional.
        - Use ATS-friendly formatting.
        - Keep the resume ideally 1-2 pages long.
        - Do not invent qualifications, skills, or experience.
        - Return valid HTML inside the JSON "html" field.
    `;

    const response = await generateContentWithRetry({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: zodToJsonSchema(resumePdfSchema)
        }
    });

    if (!response.text) {
        throw new Error("Gemini returned an empty resume response.");
    }

    const jsonContent = resumePdfSchema.parse(
        JSON.parse(response.text)
    );

    return await generatePdfFromHtml(jsonContent.html);
}

module.exports = {
    generateInterviewReport,
    generateResumePdf
};
