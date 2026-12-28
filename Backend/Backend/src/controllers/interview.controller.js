
const pdfParse = require("pdf-parse");

const {
    generateInterviewReport,
    generateResumePdf
} = require("../services/ai.service");

const interviewReportModel = require("../models/interviewReport.model");

// Check whether Gemini returned a temporary service error
function isAiUnavailable(error) {
    const status = Number(error.status || error.code);
    const message = error.message || "";

    return (
        [500, 502, 503, 504].includes(status) ||
        /\b(500|502|503|504)\b|UNAVAILABLE|high demand/i.test(message)
    );
}

/**
 * Generate interview report
 */
async function generateInterViewReportController(req, res) {
    try {
        // Check resume upload
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Resume PDF is required."
            });
        }

        const { selfDescription, jobDescription } = req.body;

        // Validate job description
        if (!jobDescription?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Job description is required."
            });
        }

        // Parse uploaded PDF
        const resumeContent = await (
            new pdfParse.PDFParse(
                Uint8Array.from(req.file.buffer)
            )
        ).getText();

        if (!resumeContent.text?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Could not extract text from the uploaded PDF."
            });
        }

        // Generate report using Gemini
        const interviewReportByAi = await generateInterviewReport({
            resume: resumeContent.text,
            selfDescription,
            jobDescription
        });

        // Save report in MongoDB
        const interviewReport = await interviewReportModel.create({
            user: req.user.id,
            resume: resumeContent.text,
            selfDescription,
            jobDescription,
            ...interviewReportByAi
        });

       return res.status(201).json({
    success: true,
    message: "Interview report generated successfully.",
    reportId: interviewReport._id.toString(),
    interviewReport
});

    } catch (error) {
        console.error("Interview generation failed:", error);

        if (isAiUnavailable(error)) {
            return res.status(503).json({
                success: false,
                message: "AI service is temporarily unavailable. Please try again later."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to generate interview report."
        });
    }
}

/**
 * Get interview report by ID
 */
async function getInterviewReportByIdController(req, res) {
    try {
        const { interviewId } = req.params;

        const interviewReport = await interviewReportModel.findOne({
            _id: interviewId,
            user: req.user.id
        });

        if (!interviewReport) {
            return res.status(404).json({
                message: "Interview report not found."
            });
        }

        return res.status(200).json({
            message: "Interview report fetched successfully.",
            interviewReport
        });

    } catch (error) {
        console.error("Fetch interview report failed:", error);

        return res.status(500).json({
            message: "Failed to fetch interview report."
        });
    }
}

/**
 * Get all interview reports
 */
async function getAllInterviewReportsController(req, res) {
    try {
        const interviewReports = await interviewReportModel
            .find({ user: req.user.id })
            .sort({ createdAt: -1 })
            .select(
                "-resume -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps -preparationPlan"
            );

        return res.status(200).json({
            message: "Interview reports fetched successfully.",
            interviewReports
        });

    } catch (error) {
        console.error("Fetch all interview reports failed:", error);

        return res.status(500).json({
            message: "Failed to fetch interview reports."
        });
    }
}

/**
 * Generate tailored resume PDF
 */
async function generateResumePdfController(req, res) {
    try {
        const { interviewReportId } = req.params;

        const interviewReport = await interviewReportModel.findOne({
            _id: interviewReportId,
            user: req.user.id
        });

        if (!interviewReport) {
            return res.status(404).json({
                message: "Interview report not found."
            });
        }

        const {
            resume,
            jobDescription,
            selfDescription
        } = interviewReport;

        const pdfBuffer = await generateResumePdf({
            resume,
            jobDescription,
            selfDescription
        });

        res.set({
            "Content-Type": "application/pdf",
            "Content-Disposition":
                `attachment; filename=resume_${interviewReportId}.pdf`
        });

        return res.send(pdfBuffer);

    } catch (error) {
        console.error("Resume PDF generation failed:", error);

        if (isAiUnavailable(error)) {
            return res.status(503).json({
                message: "AI service is temporarily unavailable. Please try again later."
            });
        }

        return res.status(500).json({
            message: "Failed to generate resume PDF."
        });
    }
}

module.exports = {
    generateInterViewReportController,
    getInterviewReportByIdController,
    getAllInterviewReportsController,
    generateResumePdfController
};
