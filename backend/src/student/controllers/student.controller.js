import prisma from "../../config/prisma.js";
import { hashPassword } from "../../shared/utils/password.util.js";

// 1. Admin only: Register student record + create login account in one step
export const registerStudent = async (req, res) => {
    try {
        const {
            name,
            email,
            collegeName,
            rollNumber,
            libraryId,
            course,
            branch,
            batch,
            tempPassword,
        } = req.body;

        if (
            !name ||
            !email ||
            !rollNumber ||
            !collegeName ||
            !course ||
            !branch ||
            !batch ||
            !tempPassword
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required fields including tempPassword",
            });
        }

        if (typeof tempPassword !== "string" || tempPassword.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Temporary password must be at least 6 characters",
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const passwordHash = await hashPassword(tempPassword);

        const result = await prisma.$transaction(async (tx) => {
            // Create login User account
            const newUser = await tx.user.create({
                data: {
                    email: normalizedEmail,
                    passwordHash,
                    role: "STUDENT",
                },
                select: {
                    id: true,
                    email: true,
                    role: true,
                },
            });

            // Create official Student record linked to User
            const newStudent = await tx.student.create({
                data: {
                    name: name.trim(),
                    email: normalizedEmail,
                    collegeName: collegeName.trim(),
                    rollNumber: rollNumber.trim(),
                    libraryId: libraryId?.trim() || null,
                    course: course.trim(),
                    branch: branch.trim(),
                    batch: Number(batch),
                    userId: newUser.id,
                },
            });

            return {
                student: newStudent,
                user: newUser,
            };
        });

        return res.status(201).json({
            success: true,
            message: "Student registered successfully",
            data: result,
        });

    } catch (error) {
        console.error("Student registration error:", error);

        if (error.code === "P2002") {
            const field = error.meta?.target?.[0] || "Field";

            return res.status(409).json({
                success: false,
                message: `${field} already exists`,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Student registration failed",
        });
    }
};

// 2. All authenticated users: Aggregated Full Student Profile
export const getFullStudentProfile = async (req, res) => {
    try {
        const { identifier } = req.params; // Can be studentId OR rollNumber

        const student = await prisma.student.findFirst({
            where: {
                OR: [
                    { id: identifier },
                    { rollNumber: identifier },
                ],
            },
            include: {
                studentProfile: true,
                stats: true,
                academicRecords: {
                    orderBy: {
                        semester: "asc",
                    },
                },
                projects: {
                    orderBy: [
                        { isPinned: "desc" },
                        { createdAt: "desc" },
                    ],
                },
                certifications: {
                    orderBy: {
                        createdAt: "desc",
                    },
                },
                badges: {
                    include: {
                        badgeCatalog: {
                            select: {
                                id: true,
                                title: true,
                                description: true,
                                imageUrl: true,
                                category: true,
                            },
                        },
                    },
                    orderBy: {
                        awardedAt: "desc",
                    },
                },
                jobApplications: {
                    include: {
                        drive: {
                            select: {
                                id: true,
                                company: true,
                                logoLetter: true,
                                role: true,
                                type: true,
                                category: true,
                                ctc: true,
                                ctcLpa: true,
                                isDreamCompany: true,
                                location: true,
                                deadline: true,
                            },
                        },
                    },
                    orderBy: {
                        createdAt: "desc",
                    },
                },
            },
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student not found",
            });
        }

        // Strict privacy: unverified certs, pending badges, job applications, and internal sync errors
        // are visible only to the student owner and ADMIN.
        const isOwner = student.userId === req.user.id;
        const isAdmin = req.user.role === "ADMIN";

        if (!isOwner && !isAdmin) {
            student.certifications = student.certifications.filter((c) => c.isVerified);
            student.badges = student.badges.filter((b) => b.status === "APPROVED");
            delete student.jobApplications;
            if (student.stats) {
                const { githubError, leetcodeError, codeforcesError, ...publicStats } = student.stats;
                student.stats = publicStats;
            }
        }

        const records = student.academicRecords;
        const latestRecord = records.length > 0 ? records[records.length - 1] : null;
        let cumulativeCgpa = 0;
        if (records.length > 0) {
            cumulativeCgpa = latestRecord?.cgpa > 0
                ? latestRecord.cgpa
                : Number((records.reduce((sum, r) => sum + r.sgpa, 0) / records.length).toFixed(2));
        }

        const summary = {
            cumulativeCgpa,
            verifiedCgpa: student.stats?.cachedCgpa ?? 0,
            activeBacklogs: latestRecord?.backlogs ?? 0,
            verifiedSemestersCount: records.filter((r) => r.isVerified).length,
            totalSemestersCount: records.length,
            verifiedProjectsCount: student.projects.filter((p) => p.isVerified).length,
            totalProjectsCount: student.projects.length,
            approvedBadgesCount: student.badges.filter((b) => b.status === "APPROVED").length,
            verifiedCertificationsCount: student.certifications.filter((c) => c.isVerified).length,
            ...(isOwner || isAdmin ? { applicationsCount: student.jobApplications?.length ?? 0 } : {}),
        };

        return res.status(200).json({
            success: true,
            message: "Full student profile fetched successfully",
            data: {
                ...student,
                summary,
            },
        });

    } catch (error) {
        console.error("Get full student profile error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch full student profile",
        });
    }
};
