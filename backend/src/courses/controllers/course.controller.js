import prisma from "../../config/prisma.js";

/**
 * ============================================================================
 * 1. GET /api/courses
 * Paginated Course Catalog with Category Filter, Search & Sorting
 * ============================================================================
 */
export async function getCourses(req, res) {
    try {
        const {
            page = 1,
            limit = 12,
            category,
            search,
            sortBy = "default",
        } = req.query;

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const take = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
        const skip = (pageNum - 1) * take;

        const where = { isPublished: true };

        // 1. Category Filter (FRONTEND, BACKEND, FULLSTACK, DEVOPS, DSA, AIML, etc.)
        if (category && category.toUpperCase() !== "ALL") {
            where.category = category.toUpperCase();
        }

        // 2. Search Filter (Title, Overview, ya Skills)
        if (search && search.trim() !== "") {
            const query = search.trim();
            where.OR = [
                { title: { contains: query, mode: "insensitive" } },
                { overview: { contains: query, mode: "insensitive" } },
                { skills: { has: query } },
            ];
        }

        // 3. Sorting
        let orderBy = [{ createdAt: "desc" }];
        if (sortBy === "rating") {
            orderBy = [{ rating: "desc" }, { reviewCount: "desc" }];
        } else if (sortBy === "enrolled" || sortBy === "popular") {
            orderBy = [{ studentsCount: "desc" }];
        } else if (sortBy === "labHours") {
            orderBy = [{ labHours: "desc" }];
        }

        const [courses, totalCourses] = await Promise.all([
            prisma.course.findMany({
                where,
                skip,
                take,
                orderBy,
            }),
            prisma.course.count({ where }),
        ]);

        return res.status(200).json({
            success: true,
            data: courses,
            pagination: {
                page: pageNum,
                limit: take,
                total: totalCourses,
                totalPages: Math.ceil(totalCourses / take) || 1,
            },
        });
    } catch (error) {
        console.error("[getCourses Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve courses catalog",
            error: error.message,
        });
    }
}

/**
 * ============================================================================
 * 2. GET /api/courses/recommended
 * Universal Profile-Based Course Recommender Engine
 * ============================================================================
 */
export async function getRecommendedCourses(req, res) {
    try {
        const userId = req.user?.id;

        // 1. Logged-in student ke projects aur branch fetch karo
        const student = userId
            ? await prisma.student.findUnique({
                where: { userId },
                include: {
                    projects: {
                        select: { techStack: true },
                    },
                },
            })
            : null;

        // 2. Student's Unified Known Skills
        const studentSkills = new Set(
            student?.projects?.flatMap((p) => p.techStack?.map((s) => s.toLowerCase().trim())) || []
        );

        // 3. Domain Progression Matrix (Universal Next Step Mapping)
        const CAREER_PATHWAYS = [
            {
                name: "Frontend to Fullstack",
                triggers: ["react", "next.js", "vue", "html", "css", "tailwind", "javascript"],
                targetCategories: ["BACKEND", "FULLSTACK"],
                reason: "Recommended to elevate your frontend projects into complete Fullstack production systems",
                score: 94,
            },
            {
                name: "Backend to Cloud & DevOps",
                triggers: ["node.js", "express", "django", "fastapi", "spring", "sql", "postgresql", "mongodb"],
                targetCategories: ["DEVOPS", "SYSTEMS"],
                reason: "Recommended next step: Master Docker, Cloud deployment, and scalable system architecture",
                score: 93,
            },
            {
                name: "DSA to Software Engineering",
                triggers: ["c++", "java", "dsa", "c", "algorithms", "data structures", "leetcode"],
                targetCategories: ["FULLSTACK", "BACKEND"],
                reason: "Bridge your problem-solving skills into real-world production software development",
                score: 91,
            },
            {
                name: "AI/ML to Production Systems",
                triggers: ["python", "machine learning", "deep learning", "pandas", "numpy", "tensorflow", "pytorch"],
                targetCategories: ["BACKEND", "DEVOPS"],
                reason: "Essential to package and deploy your AI models as scalable production web APIs",
                score: 92,
            },
        ];

        // 4. Saare published courses fetch karo
        const allCourses = await prisma.course.findMany({
            where: { isPublished: true },
            take: 30,
            orderBy: [{ rating: "desc" }],
        });

        // 5. Intelligent Matcher Loop
        const recommendations = allCourses.map((course) => {
            let matchScore = 75; // Baseline
            let matchReason = "High-demand placement foundation track";

            const courseSkillsLower = course.skills.map((s) => s.toLowerCase().trim());
            const matchedSkills = courseSkillsLower.filter((s) => studentSkills.has(s));

            // Case A: Direct Skill Expansion (Agar course me wahi skills hain jo student use karta hai)
            if (matchedSkills.length > 0) {
                matchScore = Math.min(98, 80 + matchedSkills.length * 6);
                matchReason = `Directly expands on your existing project skills: ${matchedSkills.slice(0, 3).join(", ")}`;
            }
            else {
                // Case B: Universal Career Pathway Match
                for (const pathway of CAREER_PATHWAYS) {
                    const hasTrigger = pathway.triggers.some((t) => studentSkills.has(t));
                    const isTargetCategory = pathway.targetCategories.includes(course.category);

                    if (hasTrigger && isTargetCategory) {
                        matchScore = pathway.score;
                        matchReason = pathway.reason;
                        break;
                    }
                }

                // Case C: Fresher / No projects yet (Branch-based placement guidance)
                if (matchScore === 75 && student?.branch) {
                    const branchUpper = student.branch.toUpperCase();
                    if (["CSE", "IT", "CS-AI"].includes(branchUpper) && ["DSA", "FULLSTACK"].includes(course.category)) {
                        matchScore = 88;
                        matchReason = `Foundational placement roadmap recommended for ${student.branch} branch`;
                    }
                }
            }

            return {
                ...course,
                isRecommended: true,
                matchScore,
                matchReason,
            };
        });

        // Top scored courses ko sort karo
        recommendations.sort((a, b) => b.matchScore - a.matchScore);

        return res.status(200).json({
            success: true,
            data: recommendations.slice(0, 6), // Top 6 personalized recommendations
        });
    } catch (error) {
        console.error("[getRecommendedCourses Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to generate course recommendations",
            error: error.message,
        });
    }
}
/**
 * ============================================================================
 * 3. GET /api/courses/:slug
 * Single Course Overview By Slug
 * ============================================================================
 */
export async function getCourseBySlug(req, res) {
    try {
        const { slug } = req.params;

        const course = await prisma.course.findUnique({
            where: { slug },
        });

        if (!course || !course.isPublished) {
            return res.status(404).json({
                success: false,
                message: "Course roadmap not found or currently unpublished",
            });
        }

        return res.status(200).json({
            success: true,
            data: course,
        });
    } catch (error) {
        console.error("[getCourseBySlug Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve course details",
            error: error.message,
        });
    }
}

/**
 * ============================================================================
 * 4. POST /api/courses
 * Create / Seed Curated Course Roadmap (Admin Helper)
 * ============================================================================
 */
export async function createCourse(req, res) {
    try {
        const {
            slug,
            title,
            category,
            overview,
            thumbnailUrl,
            skills = [],
            labHours = 20,
            lessonsCount = 12,
        } = req.body;

        if (!slug || !title || !category || !overview) {
            return res.status(400).json({
                success: false,
                message: "Missing mandatory fields: slug, title, category, and overview are required",
            });
        }

        const newCourse = await prisma.course.create({
            data: {
                slug: slug.trim().toLowerCase(),
                title: title.trim(),
                category: category.toUpperCase(),
                overview: overview.trim(),
                thumbnailUrl: thumbnailUrl?.trim() || null,
                skills: Array.isArray(skills) ? skills : [],
                labHours: parseInt(labHours, 10) || 20,
                lessonsCount: parseInt(lessonsCount, 10) || 12,
            },
        });

        return res.status(201).json({
            success: true,
            message: "Course roadmap created successfully",
            data: newCourse,
        });
    } catch (error) {
        console.error("[createCourse Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to create course",
            error: error.message,
        });
    }
}