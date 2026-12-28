
import {
    getAllInterviewReports,
    generateInterviewReport,
    getInterviewReportById,
    generateResumePdf
} from "../services/interview.api"

import { useContext, useEffect } from "react"
import { InterviewContext } from "../interview.context"
import { useParams } from "react-router"

export const useInterview = () => {

    const context = useContext(InterviewContext)
    const { interviewId } = useParams()

    if (!context) {
        throw new Error("useInterview must be used within an InterviewProvider")
    }

    const {
        loading,
        setLoading,
        report,
        setReport,
        reports,
        setReports
    } = context

    // Generate a new interview report
    const generateReport = async ({
        jobDescription,
        selfDescription,
        resumeFile
    }) => {
        setLoading(true)

        try {
            const response = await generateInterviewReport({
                jobDescription,
                selfDescription,
                resumeFile
            })

            const interviewReport = response?.interviewReport
            const reportId = response?.reportId || interviewReport?._id

            if (
                !interviewReport ||
                !reportId ||
                !/^[a-f\d]{24}$/i.test(String(reportId))
            ) {
                throw new Error(
                    "Interview report was generated, but a valid report ID was not returned."
                )
            }

            const savedReport = {
                ...interviewReport,
                _id: String(reportId)
            }

            setReport(savedReport)

            return savedReport

        } finally {
            setLoading(false)
        }
    }

    // Fetch one interview report
    const getReportById = async (id) => {
        if (!/^[a-f\d]{24}$/i.test(id || "")) {
            console.error("Invalid interview report ID:", id)
            setReport(null)
            return null
        }

        setLoading(true)

        try {
            const response = await getInterviewReportById(id)

            const interviewReport = response?.interviewReport ?? null

            setReport(interviewReport)

            return interviewReport

        } catch (error) {
            console.error("Failed to fetch interview report:", error)
            setReport(null)
            return null

        } finally {
            setLoading(false)
        }
    }

    // Fetch all interview reports
    const getReports = async () => {
        setLoading(true)

        try {
            const response = await getAllInterviewReports()

            const interviewReports = response?.interviewReports ?? []

            setReports(interviewReports)

            return interviewReports

        } catch (error) {
            console.error("Failed to fetch interview reports:", error)
            setReports([])
            return []

        } finally {
            setLoading(false)
        }
    }

    // Download tailored resume PDF
    const getResumePdf = async (interviewReportId) => {
        if (!/^[a-f\d]{24}$/i.test(interviewReportId || "")) {
            console.error("Invalid interview report ID:", interviewReportId)
            return
        }

        setLoading(true)

        try {
            const response = await generateResumePdf({
                interviewReportId
            })

            const url = window.URL.createObjectURL(
                new Blob([response], { type: "application/pdf" })
            )

            const link = document.createElement("a")

            link.href = url
            link.setAttribute(
                "download",
                `resume_${interviewReportId}.pdf`
            )

            document.body.appendChild(link)
            link.click()
            link.remove()

            window.URL.revokeObjectURL(url)

        } catch (error) {
            console.error("Failed to download resume PDF:", error)

        } finally {
            setLoading(false)
        }
    }

    // Fetch report data based on current route
    useEffect(() => {
        if (interviewId) {
            getReportById(interviewId)
        } else {
            getReports()
        }
    }, [interviewId])

    return {
        loading,
        report,
        reports,
        generateReport,
        getReportById,
        getReports,
        getResumePdf
    }
}
