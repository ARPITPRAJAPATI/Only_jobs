import "dotenv/config";
import bcrypt from "bcryptjs";
import prisma from "../src/config/prisma.js";
import { recomputeAllRanks } from "../src/leaderboard/services/rank.service.js";

const DEFAULT_PASSWORD = "Password@123";

function futureDate(daysFromNow) {
    return new Date(Date.now() + daysFromNow * 86_400_000);
}

async function main() {
    console.log("Seeding OnlyJobs database with full frontend dataset...");
    const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);

    // =========================================================================
    // 1. STAFF ACCOUNTS (Admin, Dean, TPO / CRPC)
    // =========================================================================
    const staffDefs = [
        {
            email: "admin@kiet.edu",
            role: "ADMIN",
            name: "Campus Admin",
        },
        {
            email: "dean.academics@kiet.edu",
            role: "DEAN",
            name: "Office of the Dean",
            staffId: "STF-DEAN01",
            designation: "Dean of Academics",
            dept: "KIET Institutional Council",
            about: "Official Academic Council notices, evaluations, and institutional policies.",
        },
        {
            email: "tpo@kiet.edu",
            role: "TPO",
            name: "Placement Cell (CRPC)",
            staffId: "STF-TPO001",
            designation: "Corporate Relations Cell",
            dept: "Campus Placement Office",
            about: "On-campus placement drives, shortlists, and recruiter coordination.",
        },
    ];

    const staffUsers = {};
    for (const s of staffDefs) {
        const user = await prisma.user.upsert({
            where: { email: s.email },
            create: { email: s.email, passwordHash, role: s.role, isActive: true },
            update: { passwordHash, role: s.role, isActive: true },
        });
        staffUsers[s.email] = user;

        if (s.role !== "ADMIN") {
            await prisma.staffRegistry.upsert({
                where: { email: s.email },
                create: {
                    email: s.email,
                    name: s.name,
                    staffId: s.staffId,
                    role: s.role,
                    userId: user.id,
                    isActive: true,
                },
                update: { name: s.name, userId: user.id, isActive: true },
            });
            await prisma.staffProfile.upsert({
                where: { userId: user.id },
                create: {
                    userId: user.id,
                    fullName: s.name,
                    designation: s.designation,
                    department: s.dept,
                    about: s.about,
                    areasOfExpertise: ["Placements", "Academics", "Student Welfare"],
                    subjects: [],
                },
                update: { fullName: s.name, designation: s.designation, department: s.dept },
            });
        }
    }

    // =========================================================================
    // 2. CURRENT DEFAULT USER: ARPIT PRAJAPATI (rollNumber: 2100290100045)
    // =========================================================================
    const arpitUser = await prisma.user.upsert({
        where: { email: "arpit.prajapati@kiet.edu" },
        create: { email: "arpit.prajapati@kiet.edu", passwordHash, role: "STUDENT", isActive: true },
        update: { passwordHash, role: "STUDENT", isActive: true },
    });

    const arpitStudent = await prisma.student.upsert({
        where: { email: "arpit.prajapati@kiet.edu" },
        create: {
            name: "Arpit Prajapati",
            email: "arpit.prajapati@kiet.edu",
            collegeName: "KIET Group of Institutions",
            rollNumber: "2100290100045",
            course: "B.Tech",
            branch: "CSE",
            batch: 2026,
            currentSemester: 7,
            userId: arpitUser.id,
        },
        update: {
            name: "Arpit Prajapati",
            branch: "CSE",
            batch: 2026,
            currentSemester: 7,
            userId: arpitUser.id,
        },
    });

    await prisma.studentProfile.upsert({
        where: { studentId: arpitStudent.id },
        create: {
            studentId: arpitStudent.id,
            username: "arpit_prajapati",
            bio: "Backend & infra enthusiast. Building things that scale, one manifest at a time. Open to SDE / DevOps internships.",
            githubUrl: "https://github.com/arpit",
            linkedinUrl: "https://linkedin.com/in/arpit-prajapati",
            leetcodeUrl: "https://leetcode.com/u/arpit_dev",
            codeforcesUrl: "https://codeforces.com/profile/arpit_cf",
            codechefUrl: "https://www.codechef.com/users/arpit_cc",
            xUrl: "https://x.com/arpit",
        },
        update: {},
    });

    // Arpit's 6 verified academic semesters (exact frontend mock-data.ts)
    const arpitSemesters = [
        { semester: 1, sgpa: 8.20, cgpa: 8.20, backlogs: 0 },
        { semester: 2, sgpa: 8.32, cgpa: 8.26, backlogs: 0 },
        { semester: 3, sgpa: 8.55, cgpa: 8.36, backlogs: 0 },
        { semester: 4, sgpa: 8.40, cgpa: 8.37, backlogs: 0 },
        { semester: 5, sgpa: 8.62, cgpa: 8.42, backlogs: 0 },
        { semester: 6, sgpa: 8.43, cgpa: 8.43, backlogs: 0 },
    ];
    for (const r of arpitSemesters) {
        await prisma.academicRecord.upsert({
            where: { studentId_semester: { studentId: arpitStudent.id, semester: r.semester } },
            create: { studentId: arpitStudent.id, ...r, isVerified: true, verifiedAt: new Date() },
            update: { sgpa: r.sgpa, cgpa: r.cgpa, backlogs: r.backlogs, isVerified: true },
        });
    }

    // Arpit's 3 projects (exact frontend mock-data.ts)
    const existingProjects = await prisma.project.findMany({
        where: { studentId: arpitStudent.id },
        select: { title: true },
    });
    const projTitles = new Set(existingProjects.map((p) => p.title));
    const arpitProjects = [
        {
            title: "KubePay",
            tagline: "Microservices payment gateway on Kubernetes with canary rollouts.",
            description: "# KubePay\n\nA **microservices payment gateway** that runs on Kubernetes. Built to learn service meshes, idempotent payment APIs and zero-downtime rollouts.\n\n- Idempotency keys on every write endpoint\n- Canary deploys using Argo Rollouts\n- 1.2k RPS sustained in k6 load tests (p95 < 80 ms)",
            githubUrl: "https://github.com/arpit/kubepay",
            demoUrl: "https://kubepay.example.com",
            techStack: ["Node.js", "Go", "PostgreSQL", "Kubernetes", "Docker"],
            isPinned: true,
            isVerified: true,
            verifiedAt: new Date("2026-03-15"),
        },
        {
            title: "DevPulse",
            tagline: "Distributed real-time monitoring with a Rust agent and WebSocket fan-out.",
            description: "# DevPulse\n\nDistributed **real-time monitoring** for student-run servers.\n\n- Agent written in Rust (≈3 MB binary)\n- WebSocket fan-out with Redis streams\n- Alert rules with a tiny DSL",
            githubUrl: "https://github.com/arpit/devpulse",
            demoUrl: null,
            techStack: ["Rust", "Redis", "Next.js", "WebSockets"],
            isPinned: true,
            isVerified: false,
            verifiedAt: null,
        },
        {
            title: "Notely",
            tagline: "Offline-first notes PWA with CRDT-based conflict-free sync.",
            description: "# Notely\n\nAn **offline-first notes PWA** with conflict-free sync.\n\n- IndexedDB storage with a CRDT merge layer\n- Installable, works without network\n- Markdown editor with live preview",
            githubUrl: "https://github.com/arpit/notely",
            demoUrl: "https://notely.example.com",
            techStack: ["TypeScript", "IndexedDB", "PWA", "Yjs"],
            isPinned: false,
            isVerified: false,
            verifiedAt: null,
        },
    ];
    for (const p of arpitProjects) {
        if (!projTitles.has(p.title)) {
            await prisma.project.create({ data: { studentId: arpitStudent.id, ...p } });
        }
    }

    // All 8 Badge Catalog items (exact frontend BADGE_CATALOG)
    const badgeDefs = [
        { title: "200+ LeetCode Solved", description: "Solve 200 or more problems on LeetCode.", imageUrl: "lucide:code", category: "DSA" },
        { title: "Hackathon Winner", description: "Podium finish at a recognised hackathon.", imageUrl: "lucide:trophy", category: "COMPETITIVE" },
        { title: "Open Source Contributor", description: "At least one merged PR in a public project.", imageUrl: "lucide:git-merge", category: "OPEN_SOURCE" },
        { title: "Codeforces Specialist", description: "Reach a rating of 1400+ on Codeforces.", imageUrl: "lucide:zap", category: "COMPETITIVE" },
        { title: "100 Day Code Streak", description: "Code on 100 consecutive days.", imageUrl: "lucide:flame", category: "DSA" },
        { title: "Full-Stack Builder", description: "Ship a deployed full-stack project.", imageUrl: "lucide:layers", category: "DEV" },
        { title: "GSoC Contributor", description: "Selected for Google Summer of Code.", imageUrl: "lucide:star", category: "OPEN_SOURCE" },
        { title: "Cloud Certified", description: "Hold an associate-level cloud certification.", imageUrl: "lucide:cloud", category: "DEV" },
    ];
    const badgeMap = {};
    for (const b of badgeDefs) {
        badgeMap[b.title] = await prisma.badgeCatalog.upsert({
            where: { title: b.title },
            create: b,
            update: { description: b.description, imageUrl: b.imageUrl, category: b.category },
        });
    }

    // Arpit's 4 StudentBadges (exact frontend mock-data.ts)
    const existingBadges = await prisma.studentBadge.findMany({
        where: { studentId: arpitStudent.id },
        select: { title: true },
    });
    const ownedBadgeTitles = new Set(existingBadges.map((b) => b.title));
    const arpitBadges = [
        { title: "200+ LeetCode Solved", proofUrl: "https://leetcode.com/u/arpit", status: "APPROVED", awardedBy: "tpo-admin", awardedAt: new Date("2026-08-10T09:00:00Z"), isPinned: true },
        { title: "Open Source Contributor", proofUrl: "https://github.com/example/repo/pull/123", status: "APPROVED", awardedBy: "tpo-admin", awardedAt: new Date("2026-09-01T09:00:00Z"), isPinned: true },
        { title: "Hackathon Winner", proofUrl: "https://devfolio.co/projects/kubepay", status: "PENDING", awardedBy: null, awardedAt: null, isPinned: false },
        { title: "Codeforces Specialist", proofUrl: "https://codeforces.com/profile/arpit", status: "REJECTED", reviewedBy: "tpo-admin", reviewedAt: new Date("2026-09-20T09:00:00Z"), isPinned: false },
    ];
    for (const b of arpitBadges) {
        if (!ownedBadgeTitles.has(b.title)) {
            await prisma.studentBadge.create({
                data: {
                    studentId: arpitStudent.id,
                    badgeId: badgeMap[b.title].id,
                    title: b.title,
                    proofUrl: b.proofUrl,
                    status: b.status,
                    awardedBy: b.awardedBy ?? null,
                    awardedAt: b.awardedAt ?? null,
                    reviewedBy: b.reviewedBy ?? null,
                    reviewedAt: b.reviewedAt ?? null,
                    isPinned: b.isPinned,
                },
            });
        }
    }

    // Arpit's 3 Certifications (exact frontend mock-data.ts)
    const existingCerts = await prisma.certification.findMany({
        where: { studentId: arpitStudent.id },
        select: { title: true },
    });
    const certTitles = new Set(existingCerts.map((c) => c.title));
    const arpitCerts = [
        { title: "Full-Stack Web Development — Level 1", issuer: "KIET Campus Platform", issuedAt: new Date("2026-05-14"), isVerified: true, verifiedAt: new Date("2026-05-15") },
        { title: "AWS Certified Cloud Practitioner", issuer: "Amazon Web Services", credentialUrl: "https://www.credly.com/badges/example", issuedAt: new Date("2026-02-03"), isVerified: true, verifiedAt: new Date("2026-02-05") },
        { title: "Data Structures and Algorithms (Elite)", issuer: "NPTEL", credentialUrl: "https://nptel.ac.in/noc/example", issuedAt: new Date("2025-11-20"), isVerified: true, verifiedAt: new Date("2025-11-22") },
    ];
    for (const c of arpitCerts) {
        if (!certTitles.has(c.title)) {
            await prisma.certification.create({ data: { studentId: arpitStudent.id, ...c } });
        }
    }

    // =========================================================================
    // 3. ALL 24 STUDENTS + STATS (exact frontend rankings-data.ts)
    // =========================================================================
    const allStatsStudents = [
        { name: "Arpit Prajapati", roll: "2100290100045", email: "arpit.prajapati@kiet.edu", branch: "CSE", batch: 2026, sem: 7, cgpa: 8.43, backlogs: 0, gh: "arpit", ghC: 826, ghCm: 690, ghPr: 88, ghR: 32, lc: "arpit_dev", lcS: 526, lcE: 184, lcM: 276, lcH: 66, lcR: 1742, cf: "arpit_cf", cfR: 1312, cfM: 1358, cfS: 244, fl: 194, isArpit: true },
        { name: "Ananya Sharma", roll: "2200290100018", email: "ananya.sharma@kiet.edu", branch: "CSE", batch: 2026, sem: 7, cgpa: 9.48, backlogs: 0, gh: "ananya-dev", ghC: 1184, ghCm: 964, ghPr: 128, ghR: 44, lc: "ananya_sharma", lcS: 782, lcE: 210, lcM: 412, lcH: 160, lcR: 2146, cf: "ananya_cf", cfR: 1842, cfM: 1915, cfS: 642, fl: 318 },
        { name: "Rohan Verma", roll: "2200290130089", email: "rohan.verma@kiet.edu", branch: "CS-AI", batch: 2026, sem: 7, cgpa: 9.12, backlogs: 0, gh: "rohanverma-ai", ghC: 932, ghCm: 780, ghPr: 96, ghR: 38, lc: "rohan_verma", lcS: 845, lcE: 260, lcM: 430, lcH: 155, lcR: 2218, cf: "rohan_v", cfR: 1924, cfM: 1960, cfS: 718, fl: 284 },
        { name: "Siddharth Mishra", roll: "2200290120041", email: "siddharth.mishra@kiet.edu", branch: "IT", batch: 2026, sem: 7, cgpa: 8.95, backlogs: 0, gh: "siddharth-m", ghC: 1340, ghCm: 1090, ghPr: 164, ghR: 56, lc: "sid_mishra", lcS: 694, lcE: 198, lcM: 374, lcH: 122, lcR: 1986, cf: "sid_cf", cfR: 1684, cfM: 1732, cfS: 495, fl: 392 },
        { name: "Priya Nair", roll: "2200290100112", email: "priya.nair@kiet.edu", branch: "CSE", batch: 2027, sem: 5, cgpa: 9.36, backlogs: 0, gh: "priya-nair", ghC: 760, ghCm: 642, ghPr: 74, ghR: 29, lc: "priyanair", lcS: 618, lcE: 224, lcM: 312, lcH: 82, lcR: 1894, cf: "priya_cf", cfR: 1598, cfM: 1645, cfS: 382, fl: 204 },
        { name: "Kabir Malhotra", roll: "2200290100077", email: "kabir.malhotra@kiet.edu", branch: "CSE", batch: 2026, sem: 7, cgpa: 8.68, backlogs: 0, gh: "kabirmalhotra", ghC: 848, ghCm: 702, ghPr: 92, ghR: 34, lc: "kabir_m", lcS: 662, lcE: 180, lcM: 366, lcH: 116, lcR: 2024, cf: "kabir_cp", cfR: 1765, cfM: 1802, cfS: 540, fl: 162 },
        { name: "Sneha Kulkarni", roll: "2200290130024", email: "sneha.kulkarni@kiet.edu", branch: "CS-AI", batch: 2027, sem: 5, cgpa: 9.21, backlogs: 0, gh: "snehakulkarni", ghC: 1015, ghCm: 834, ghPr: 112, ghR: 41, lc: "sneha_k", lcS: 548, lcE: 190, lcM: 282, lcH: 76, lcR: 1812, cf: "sneha_cf", cfR: 1476, cfM: 1510, cfS: 298, fl: 238 },
        { name: "Devansh Tiwari", roll: "2200290310019", email: "devansh.tiwari@kiet.edu", branch: "ECE", batch: 2026, sem: 7, cgpa: 8.84, backlogs: 0, gh: "devanshtiwari", ghC: 612, ghCm: 518, ghPr: 54, ghR: 27, lc: "devansh_t", lcS: 604, lcE: 214, lcM: 304, lcH: 86, lcR: 1865, cf: "devansh_ec", cfR: 1612, cfM: 1658, cfS: 412, fl: 118 },
        { name: "Ishita Gupta", roll: "2200290120063", email: "ishita.gupta@kiet.edu", branch: "IT", batch: 2027, sem: 5, cgpa: 9.08, backlogs: 0, gh: "ishitagupta", ghC: 714, ghCm: 608, ghPr: 66, ghR: 26, lc: "ishita_g", lcS: 492, lcE: 178, lcM: 254, lcH: 60, lcR: 1768, cf: "ishita_cf", cfR: 1418, cfM: 1448, cfS: 276, fl: 146 },
        { name: "Harshvardhan Singh", roll: "2200290100156", email: "harsh.singh@kiet.edu", branch: "CSE", batch: 2026, sem: 7, cgpa: 8.21, backlogs: 0, gh: "harshsingh-dev", ghC: 540, ghCm: 462, ghPr: 42, ghR: 22, lc: "harsh_singh", lcS: 632, lcE: 242, lcM: 318, lcH: 72, lcR: 1824, cf: "harsh_cf", cfR: 1524, cfM: 1580, cfS: 356, fl: 92 },
        { name: "Meera Joshi", roll: "2200290310072", email: "meera.joshi@kiet.edu", branch: "ECE", batch: 2027, sem: 5, cgpa: 9.18, backlogs: 0, gh: "meerajoshi", ghC: 688, ghCm: 582, ghPr: 58, ghR: 24, lc: "meera_j", lcS: 412, lcE: 162, lcM: 206, lcH: 44, lcR: 1648, cf: "meera_cf", cfR: 1364, cfM: 1392, cfS: 215, fl: 158 },
        { name: "Aarav Bansal", roll: "2300290100021", email: "aarav.bansal@kiet.edu", branch: "CSE", batch: 2028, sem: 3, cgpa: 8.79, backlogs: 0, gh: "aaravbansal", ghC: 634, ghCm: 540, ghPr: 52, ghR: 19, lc: "aarav_b", lcS: 445, lcE: 174, lcM: 222, lcH: 49, lcR: 1692, cf: "aarav_cf", cfR: 1442, cfM: 1468, cfS: 268, fl: 86 },
        { name: "Tanvi Saxena", roll: "2200290120098", email: "tanvi.saxena@kiet.edu", branch: "IT", batch: 2026, sem: 7, cgpa: 8.72, backlogs: 0, gh: "tanvisaxena", ghC: 486, ghCm: 412, ghPr: 36, ghR: 21, lc: "tanvi_s", lcS: 542, lcE: 228, lcM: 264, lcH: 50, lcR: 1704, cf: "tanvi_cf", cfR: 1284, cfM: 1320, cfS: 196, fl: 132 },
        { name: "Nikhil Chaudhary", roll: "2200290210033", email: "nikhil.chaudhary@kiet.edu", branch: "EE", batch: 2026, sem: 7, cgpa: 8.61, backlogs: 0, gh: "nikhil-ch", ghC: 562, ghCm: 488, ghPr: 39, ghR: 18, lc: "nikhil_ee", lcS: 386, lcE: 156, lcM: 192, lcH: 38, lcR: 1612, cf: "nikhil_cf", cfR: 1245, cfM: 1290, cfS: 184, fl: 74 },
        { name: "Riya Agarwal", roll: "2300290130048", email: "riya.agarwal@kiet.edu", branch: "CS-AI", batch: 2028, sem: 3, cgpa: 8.54, backlogs: 0, gh: "riyaagarwal", ghC: 554, ghCm: 470, ghPr: 48, ghR: 22, lc: "riya_ag", lcS: 348, lcE: 144, lcM: 170, lcH: 34, lcR: 1584, cf: "riya_cf", cfR: 1218, cfM: 1248, cfS: 162, fl: 188 },
        { name: "Kunal Deshmukh", roll: "2200290400015", email: "kunal.deshmukh@kiet.edu", branch: "ME", batch: 2026, sem: 7, cgpa: 8.49, backlogs: 0, gh: "kunal-deshmukh", ghC: 412, ghCm: 356, ghPr: 28, ghR: 16, lc: "kunal_me", lcS: 294, lcE: 136, lcM: 134, lcH: 24, lcR: 1538, cf: "kunal_cf", cfR: 1186, cfM: 1212, cfS: 142, fl: 64 },
        { name: "Aditi Rao", roll: "2200290100188", email: "aditi.rao@kiet.edu", branch: "CSE", batch: 2027, sem: 5, cgpa: 8.38, backlogs: 0, gh: "aditirao", ghC: 388, ghCm: 320, ghPr: 34, ghR: 17, lc: "aditi_rao", lcS: 406, lcE: 172, lcM: 196, lcH: 38, lcR: 1622, cf: "aditi_cf", cfR: 1142, cfM: 1190, cfS: 136, fl: 112 },
        { name: "Yashwant Kumar", roll: "2200290310114", email: "yashwant.kumar@kiet.edu", branch: "ECE", batch: 2027, sem: 5, cgpa: 8.04, backlogs: 0, gh: "yashwant-k", ghC: 432, ghCm: 368, ghPr: 26, ghR: 15, lc: "yash_ece", lcS: 358, lcE: 154, lcM: 174, lcH: 30, lcR: 1554, cf: "yash_cf", cfR: 1098, cfM: 1140, cfS: 122, fl: 58 },
        { name: "Shruti Pandey", roll: "2300290120077", email: "shruti.pandey@kiet.edu", branch: "IT", batch: 2028, sem: 3, cgpa: 8.28, backlogs: 0, gh: "shrutipandey", ghC: 342, ghCm: 292, ghPr: 24, ghR: 14, lc: "shruti_p", lcS: 274, lcE: 126, lcM: 128, lcH: 20, lcR: 1492, cf: "shruti_cf", cfR: 1044, cfM: 1086, cfS: 98, fl: 104 },
        { name: "Pranav Dubey", roll: "2200290000042", email: "pranav.dubey@kiet.edu", branch: "CE", batch: 2026, sem: 7, cgpa: 8.15, backlogs: 0, gh: "pranavdubey", ghC: 268, ghCm: 230, ghPr: 16, ghR: 11, lc: "pranav_ce", lcS: 218, lcE: 110, lcM: 96, lcH: 12, lcR: 1446, cf: "pranav_cf", cfR: 964, cfM: 998, cfS: 74, fl: 48 },
        { name: "Vanshika Jain", roll: "2400290100064", email: "vanshika.jain@kiet.edu", branch: "CSE", batch: 2029, sem: 1, cgpa: 7.92, backlogs: 0, gh: "vanshikajain", ghC: 296, ghCm: 248, ghPr: 18, ghR: 12, lc: "vanshika_j", lcS: 234, lcE: 132, lcM: 90, lcH: 12, lcR: 1468, cf: "vanshika_cf", cfR: 912, cfM: 940, cfS: 68, fl: 82 },
        { name: "Mohit Rawat", roll: "2300290210061", email: "mohit.rawat@kiet.edu", branch: "EE", batch: 2028, sem: 3, cgpa: 7.84, backlogs: 0, gh: "mohitrawat", ghC: 214, ghCm: 184, ghPr: 12, ghR: 10, lc: "mohit_rawat", lcS: 176, lcE: 98, lcM: 68, lcH: 10, lcR: 1408, cf: "mohit_cf", cfR: 842, cfM: 874, cfS: 52, fl: 39 },
        { name: "Ayush Mishra", roll: "2400290400083", email: "ayush.mishra@kiet.edu", branch: "ME", batch: 2029, sem: 1, cgpa: 7.62, backlogs: 0, gh: "ayushmishra", ghC: 178, ghCm: 152, ghPr: 8, ghR: 8, lc: "ayush_m", lcS: 142, lcE: 84, lcM: 52, lcH: 6, lcR: 0, cf: null, cfR: 0, cfM: 0, cfS: 0, fl: 28 },
        { name: "Kavya Saini", roll: "2400290000091", email: "kavya.saini@kiet.edu", branch: "CE", batch: 2029, sem: 1, cgpa: 7.45, backlogs: 1, gh: "kavyasaini", ghC: 132, ghCm: 118, ghPr: 5, ghR: 6, lc: "kavya_saini", lcS: 108, lcE: 72, lcM: 32, lcH: 4, lcR: 0, cf: null, cfR: 0, cfM: 0, cfS: 0, fl: 22 },
        { name: "Sneha Rawat", roll: "2226101800018", email: "sneha.2226cs1018@kiet.edu", branch: "CSE", batch: 2027, sem: 5, cgpa: 8.66, backlogs: 0, gh: "sneharawat", ghC: 618, ghCm: 504, ghPr: 64, ghR: 25, lc: "sneha_rawat", lcS: 468, lcE: 168, lcM: 244, lcH: 56, lcR: 1756, cf: "sneharawat_cf", cfR: 1388, cfM: 1420, cfS: 230, fl: 176, isSneha: true },
    ];

    let snehaUser = null;
    for (const p of allStatsStudents) {
        let studentId;
        if (p.isArpit) {
            studentId = arpitStudent.id;
        } else {
            const u = await prisma.user.upsert({
                where: { email: p.email },
                create: { email: p.email, passwordHash, role: "STUDENT", isActive: true },
                update: {},
            });
            if (p.isSneha) snehaUser = u;
            const st = await prisma.student.upsert({
                where: { email: p.email },
                create: {
                    name: p.name,
                    email: p.email,
                    collegeName: "KIET Group of Institutions",
                    rollNumber: p.roll,
                    course: "B.Tech",
                    branch: p.branch,
                    batch: p.batch,
                    currentSemester: p.sem,
                    userId: u.id,
                },
                update: { name: p.name, branch: p.branch, batch: p.batch, currentSemester: p.sem, userId: u.id },
            });
            studentId = st.id;
            await prisma.studentProfile.upsert({
                where: { studentId },
                create: {
                    studentId,
                    username: p.gh,
                    bio: `${p.branch} student · Batch ${p.batch} at KIET Group of Institutions.`,
                    githubUrl: p.gh ? `https://github.com/${p.gh}` : null,
                    leetcodeUrl: p.lc ? `https://leetcode.com/u/${p.lc}` : null,
                    codeforcesUrl: p.cf ? `https://codeforces.com/profile/${p.cf}` : null,
                },
                update: {},
            });
            await prisma.academicRecord.upsert({
                where: { studentId_semester: { studentId, semester: Math.max(1, p.sem - 1) } },
                create: {
                    studentId,
                    semester: Math.max(1, p.sem - 1),
                    sgpa: p.cgpa,
                    cgpa: p.cgpa,
                    backlogs: p.backlogs,
                    isVerified: true,
                    verifiedAt: new Date(),
                },
                update: { sgpa: p.cgpa, cgpa: p.cgpa, backlogs: p.backlogs, isVerified: true },
            });
        }

        await prisma.studentStats.upsert({
            where: { studentId },
            create: {
                studentId,
                githubUsername: p.gh,
                githubContributions: p.ghC,
                githubCommits: p.ghCm,
                githubPrs: p.ghPr,
                githubRepos: p.ghR,
                githubStatus: "SYNCED",
                githubLastSyncedAt: new Date(),
                leetcodeUsername: p.lc,
                leetcodeSolved: p.lcS,
                leetcodeEasy: p.lcE,
                leetcodeMedium: p.lcM,
                leetcodeHard: p.lcH,
                leetcodeRating: p.lcR,
                leetcodeStatus: "SYNCED",
                leetcodeLastSyncedAt: new Date(),
                codeforcesUsername: p.cf,
                codeforcesRating: p.cfR,
                codeforcesMaxRating: p.cfM,
                codeforcesSolved: p.cfS,
                codeforcesStatus: p.cf ? "SYNCED" : "IDLE",
                codeforcesLastSyncedAt: p.cf ? new Date() : null,
                followersCount: p.fl,
            },
            update: {
                githubContributions: p.ghC,
                githubCommits: p.ghCm,
                githubPrs: p.ghPr,
                githubRepos: p.ghR,
                leetcodeSolved: p.lcS,
                leetcodeEasy: p.lcE,
                leetcodeMedium: p.lcM,
                leetcodeHard: p.lcH,
                leetcodeRating: p.lcR,
                codeforcesRating: p.cfR,
                codeforcesMaxRating: p.cfM,
                codeforcesSolved: p.cfS,
                followersCount: p.fl,
            },
        });
    }

    // =========================================================================
    // 4. ALUMNI DIRECTORY (All 6 exact frontend alumni + 14 more KIET alumni)
    // =========================================================================
    const alumniRecords = [
        // Exact 6 from frontend/src/app/alumni/page.tsx
        { fullName: "Arpit Prajapati", workEmail: "arpit.prajapati@kiet.edu", avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=80", company: "Microsoft", role: "Software Development Engineer II", batch: "Class of 2024", passoutYear: 2024, branch: "CSE", domain: "Distributed Systems", skills: ["Next.js", "Distributed Systems", "Azure", "C++"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Priya Verma", avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=160&q=80", company: "Swiggy", role: "Staff Frontend Engineer", batch: "Class of 2023", passoutYear: 2023, branch: "IT", domain: "Frontend & Mobile", skills: ["React Native", "Figma", "System Design", "Performance"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Siddharth Sen", avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=160&q=80", company: "Amazon", role: "Cloud Infrastructure SDE", batch: "Class of 2022", passoutYear: 2022, branch: "CSE", domain: "Cloud & DevOps", skills: ["Golang", "Kubernetes", "DynamoDB", "Microservices"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Rohan Gupta", avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80", company: "Atlassian", role: "Site Reliability Engineer", batch: "Class of 2021", passoutYear: 2021, branch: "ECE", domain: "Cloud & DevOps", skills: ["Terraform", "Kafka", "Linux Internals", "Python"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Ananya Sharma", avatarUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=160&q=80", company: "NVIDIA", role: "AI / Machine Learning Engineer", batch: "Class of 2024", passoutYear: 2024, branch: "CS-AI", domain: "AI / ML", skills: ["PyTorch", "CUDA", "TensorRT", "Computer Vision"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Ayush Saxena", avatarUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=160&q=80", company: "Goldman Sachs", role: "Quantitative Software Engineer", batch: "Class of 2023", passoutYear: 2023, branch: "CSE", domain: "Quant & FinTech", skills: ["C++20", "Low Latency", "Algorithmic Trading", "SQL"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        // 14 additional KIET alumni for rich multi-company & batch filter testing
        { fullName: "Megha Kapoor", avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=160&q=80", company: "Google", role: "Software Engineer III", batch: "Class of 2023", passoutYear: 2023, branch: "CS-AI", domain: "AI / ML", skills: ["Python", "JAX", "Transformers", "C++"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Karan Mehta", avatarUrl: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=160&q=80", company: "Razorpay", role: "Senior Backend Engineer", batch: "Class of 2022", passoutYear: 2022, branch: "CSE", domain: "FinTech Engineering", skills: ["Go", "PostgreSQL", "Redis", "Payments"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Neha Bhatia", avatarUrl: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=160&q=80", company: "Uber", role: "Backend Systems Engineer", batch: "Class of 2024", passoutYear: 2024, branch: "CSE", domain: "Distributed Systems", skills: ["Go", "Kafka", "Microservices", "gRPC"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Aditya Raj", avatarUrl: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=160&q=80", company: "Flipkart", role: "SDE II — Supply Chain", batch: "Class of 2022", passoutYear: 2022, branch: "IT", domain: "Backend & APIs", skills: ["Java", "Spring Boot", "MySQL", "Elasticsearch"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Shreya Jain", avatarUrl: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=160&q=80", company: "Adobe", role: "Computer Scientist", batch: "Class of 2021", passoutYear: 2021, branch: "CSE", domain: "Frontend & Mobile", skills: ["TypeScript", "WebAssembly", "React", "Canvas"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Vikram Malhotra", avatarUrl: "https://images.unsplash.com/photo-1463453091185-61582044d556?auto=format&fit=crop&w=160&q=80", company: "CRED", role: "Platform Engineer", batch: "Class of 2023", passoutYear: 2023, branch: "CSE", domain: "FinTech Engineering", skills: ["Java", "DynamoDB", "AWS", "Kafka"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Ritika Srivastava", avatarUrl: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=160&q=80", company: "Zomato", role: "Android Lead Engineer", batch: "Class of 2022", passoutYear: 2022, branch: "IT", domain: "Frontend & Mobile", skills: ["Kotlin", "Jetpack Compose", "Coroutines", "GraphQL"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Harshit Goyal", avatarUrl: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=160&q=80", company: "Oracle", role: "Database Internals Engineer", batch: "Class of 2021", passoutYear: 2021, branch: "CSE", domain: "Distributed Systems", skills: ["C", "C++", "SQL Internals", "Linux"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Divya Nair", avatarUrl: "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?auto=format&fit=crop&w=160&q=80", company: "Postman", role: "Staff Engineer — Runtime", batch: "Class of 2022", passoutYear: 2022, branch: "IT", domain: "Enterprise SaaS Architecture", skills: ["Node.js", "TypeScript", "Docker", "APIs"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Akash Patel", avatarUrl: "https://images.unsplash.com/photo-1504257432389-52343af06ae3?auto=format&fit=crop&w=160&q=80", company: "PhonePe", role: "SDE II — UPI Core", batch: "Class of 2023", passoutYear: 2023, branch: "CSE", domain: "FinTech Engineering", skills: ["Java", "Aerospike", "Kafka", "Distributed Locks"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Kritika Bansal", avatarUrl: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=160&q=80", company: "Salesforce", role: "Security Engineer", batch: "Class of 2024", passoutYear: 2024, branch: "ECE", domain: "Cloud & DevOps", skills: ["AppSec", "OAuth2", "Kubernetes", "Python"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Manav Khanna", avatarUrl: "https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?auto=format&fit=crop&w=160&q=80", company: "Cisco", role: "Network Systems SDE", batch: "Class of 2021", passoutYear: 2021, branch: "ECE", domain: "Computer Networks & Protocols", skills: ["C", "BGP", "DPDK", "Linux Kernel"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Pallavi Mishra", avatarUrl: "https://images.unsplash.com/photo-1534751516642-a1af1ef26a56?auto=format&fit=crop&w=160&q=80", company: "Snowflake", role: "Data Platform Engineer", batch: "Class of 2023", passoutYear: 2023, branch: "CS-AI", domain: "AI / ML", skills: ["SQL", "Spark", "Snowflake", "Python"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
        { fullName: "Varun Chopra", avatarUrl: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=160&q=80", company: "Zepto", role: "SDE II — Growth & Pricing", batch: "Class of 2024", passoutYear: 2024, branch: "CSE", domain: "E-Commerce Tech", skills: ["Go", "PostgreSQL", "Next.js", "Redis"], linkedinUrl: "https://linkedin.com", verifiedByTpo: true },
    ];

    const existingAlumni = await prisma.alumniDirectory.findMany({ select: { fullName: true, company: true } });
    const existingAlumniKeys = new Set(existingAlumni.map((a) => `${a.fullName}|${a.company}`));
    const alumniToInsert = alumniRecords.filter((a) => !existingAlumniKeys.has(`${a.fullName}|${a.company}`));
    if (alumniToInsert.length > 0) {
        await prisma.alumniDirectory.createMany({ data: alumniToInsert });
    }

    // =========================================================================
    // 5. JOB DRIVES (All 8 exact frontend TPO_DRIVES_DATA)
    // =========================================================================
    const driveDefs = [
        { company: "Microsoft", logoLetter: "MS", role: "Software Development Engineer (SDE 1)", type: "FULL_TIME", category: "SDE", ctc: "₹44.5 LPA", ctcLpa: 44.5, isDreamCompany: true, location: "Hyderabad / Bengaluru", deadline: futureDate(20), cgpaCutoff: 7.5, allowedBranches: ["CSE", "IT", "CS-AI"], maxBacklogs: 0, minVerifiedBadges: 2, batch: "2026 Batch", requiredTrack: "Full Stack Next.js or DSA Mastery", description: "Design and develop highly scalable distributed cloud services across Azure Core Engineering." },
        { company: "Amazon", logoLetter: "AMZ", role: "Software Development Engineer Intern", type: "INTERNSHIP", category: "INTERN", ctc: "₹1.10 Lakh / mo", ctcLpa: 13.2, isDreamCompany: true, location: "Bengaluru / Hyderabad", deadline: futureDate(22), cgpaCutoff: 7.0, allowedBranches: ["CSE", "IT", "CS-AI", "ECE"], maxBacklogs: 0, minVerifiedBadges: 1, batch: "2026 & 2027 Batch", requiredTrack: "DSA Mastery in C++ (Phase 2 Passed)", description: "6-month pre-placement internship with Amazon Prime Video and Fulfillment Technologies." },
        { company: "Cisco Systems", logoLetter: "CS", role: "Cloud Security & Network Systems Engineer", type: "FULL_TIME", category: "DEVOPS", ctc: "₹18.0 LPA", ctcLpa: 18.0, isDreamCompany: true, location: "Bengaluru", deadline: futureDate(25), cgpaCutoff: 7.0, allowedBranches: ["CSE", "IT", "ECE", "EE"], maxBacklogs: 0, minVerifiedBadges: 0, batch: "2026 Batch", requiredTrack: "Cloud Native Kubernetes or Pen-Testing", description: "Zero Trust architecture, BGP telemetry routing, and enterprise edge container security." },
        { company: "Atlassian", logoLetter: "ATL", role: "Graduate Software Engineer", type: "FULL_TIME", category: "SDE", ctc: "₹52.0 LPA", ctcLpa: 52.0, isDreamCompany: true, location: "Remote / Bengaluru", deadline: futureDate(28), cgpaCutoff: 8.5, allowedBranches: ["CSE", "IT"], maxBacklogs: 0, minVerifiedBadges: 3, batch: "2026 Batch", requiredTrack: "Distributed Systems or Golang Backend", description: "Build Jira and Confluence backend microservices operating at petabyte multi-region scale." },
        { company: "Swiggy", logoLetter: "SW", role: "Associate Frontend Engineer", type: "FULL_TIME", category: "SDE", ctc: "₹24.0 LPA", ctcLpa: 24.0, isDreamCompany: true, location: "Bengaluru", deadline: futureDate(30), cgpaCutoff: 6.8, allowedBranches: ["CSE", "IT", "CS-AI", "ECE", "ME"], maxBacklogs: 1, minVerifiedBadges: 0, batch: "2026 Batch", requiredTrack: "Complete Web Design & Front-End", description: "High-speed mobile web delivery, micro-frontends, and checkout web performance optimization." },
        { company: "Oracle Corporation", logoLetter: "ORC", role: "Database & Cloud Infrastructure Specialist", type: "FULL_TIME", category: "DATA", ctc: "₹21.5 LPA", ctcLpa: 21.5, isDreamCompany: true, location: "Noida / Hyderabad", deadline: futureDate(33), cgpaCutoff: 7.2, allowedBranches: ["CSE", "IT", "CS-AI"], maxBacklogs: 0, minVerifiedBadges: 0, batch: "2026 Batch", requiredTrack: "Production PostgreSQL & DB Architecture", description: "Exadata query performance tuning, distributed consensus engines, and autonomous Linux clusters." },
        { company: "TCS Digital", logoLetter: "TCS", role: "System Engineer · Digital Cadre", type: "FULL_TIME", category: "SDE", ctc: "₹7.5 LPA", ctcLpa: 7.5, isDreamCompany: false, location: "Pan India", deadline: futureDate(18), cgpaCutoff: 6.5, allowedBranches: ["CSE", "IT", "CS-AI", "ECE", "EE", "ME", "CE"], maxBacklogs: 1, minVerifiedBadges: 0, batch: "2026 Batch", requiredTrack: "Core Engineering Foundations", description: "Enterprise transformation, cloud migration, and Java Spring Boot microservices." },
        { company: "Texas Instruments", logoLetter: "TI", role: "Embedded Firmware & Systems Engineer", type: "FULL_TIME", category: "DEVOPS", ctc: "₹26.0 LPA", ctcLpa: 26.0, isDreamCompany: true, location: "Bengaluru", deadline: futureDate(36), cgpaCutoff: 7.5, allowedBranches: ["ECE", "EE"], maxBacklogs: 0, minVerifiedBadges: 0, batch: "2026 Batch", requiredTrack: "Hardware RTOS & C Firmware", description: "Real-time operating systems, low-power ARM architecture, and automotive radar firmware." },
    ];

    const existingDrives = await prisma.jobDrive.findMany();
    const driveMap = new Map(existingDrives.map((d) => [`${d.company}|${d.role}`, d]));
    for (const d of driveDefs) {
        const key = `${d.company}|${d.role}`;
        if (!driveMap.has(key)) {
            const created = await prisma.jobDrive.create({ data: d });
            driveMap.set(key, created);
        }
    }

    // Arpit's 3 exact initial applications from frontend/src/app/jobs/page.tsx
    const arpitApps = [
        { key: "Amazon|Software Development Engineer Intern", stage: "TECHNICAL_INTERVIEW", accepted: false },
        { key: "Microsoft|Software Development Engineer (SDE 1)", stage: "OA_SHORTLISTED", accepted: false },
        { key: "TCS Digital|System Engineer · Digital Cadre", stage: "OFFERED", accepted: false },
    ];
    for (const a of arpitApps) {
        const drive = driveMap.get(a.key);
        if (drive) {
            await prisma.jobApplication.upsert({
                where: { driveId_studentId: { driveId: drive.id, studentId: arpitStudent.id } },
                create: { driveId: drive.id, studentId: arpitStudent.id, currentStage: a.stage, isOfferAccepted: a.accepted },
                update: {},
            });
        }
    }

    // =========================================================================
    // 6. OFF-CAMPUS POSTINGS (All 6 exact frontend OFFCAMPUS_POSTINGS)
    // =========================================================================
    const offCampusDefs = [
        { company: "Google", logoLetter: "GOOG", role: "Software Student Training in Engineering Program (STEP Intern)", type: "INTERNSHIP", compensation: "₹1,25,000 / mo", location: "Bengaluru / Hyderabad", batchEligible: "2026 & 2027 Undergraduates", deadline: futureDate(19), requiredSkills: ["C++", "Java", "Python", "Data Structures", "Algorithms"], portalSource: "Google Student Careers Portal", applyUrl: "https://careers.google.com/jobs/results/step-intern-india", isHot: true },
        { company: "Uber", logoLetter: "UBER", role: "Software Engineer · HackTag Global Challenge 2026", type: "FULL_TIME", compensation: "₹38.5 LPA", location: "Bengaluru", batchEligible: "2026 Batch (B.Tech All Branches)", deadline: futureDate(21), requiredSkills: ["Go", "Java", "Distributed Systems", "Kafka", "System Design"], portalSource: "Uber Engineering Careers", applyUrl: "https://uber.com/careers/engineering-campus", isHot: true },
        { company: "Goldman Sachs", logoLetter: "GS", role: "Engineering Campus Hiring Program (Analyst)", type: "FULL_TIME", compensation: "₹28.0 LPA", location: "Bengaluru / Hyderabad", batchEligible: "2026 Graduating Batch", deadline: futureDate(24), requiredSkills: ["Problem Solving", "C++", "Java", "Math/Quant", "OS Fundamentals"], portalSource: "Goldman Sachs Student Programs", applyUrl: "https://goldmansachs.com/careers/students", isHot: false },
        { company: "Razorpay", logoLetter: "RZP", role: "Frontend Engineering Intern · Core Checkout Platform", type: "INTERNSHIP", compensation: "₹65,000 / mo", location: "Remote / Bengaluru", batchEligible: "Pre-final & Final Year", deadline: futureDate(27), requiredSkills: ["React", "Next.js", "TypeScript", "TailwindCSS", "Web Performance"], portalSource: "Razorpay Careers Hub", applyUrl: "https://razorpay.com/jobs/frontend-intern", isHot: true },
        { company: "CRED", logoLetter: "CRED", role: "Backend Systems Developer · Payments & Ledger", type: "FULL_TIME", compensation: "₹32.0 LPA", location: "Bengaluru", batchEligible: "2026 Batch", deadline: futureDate(29), requiredSkills: ["Go", "PostgreSQL", "Redis", "High-Throughput Concurrency"], portalSource: "CRED Careers", applyUrl: "https://cred.club/careers/backend", isHot: false },
        { company: "Zomato", logoLetter: "ZOM", role: "Associate Mobile Engineer (React Native / iOS)", type: "FULL_TIME", compensation: "₹22.0 LPA", location: "Gurugram / Hybrid", batchEligible: "2026 Batch", deadline: futureDate(32), requiredSkills: ["React Native", "TypeScript", "Redux Toolkit", "Mobile Animations"], portalSource: "Zomato Feeding India Tech", applyUrl: "https://zomato.com/careers", isHot: false },
    ];
    const existingOff = await prisma.offCampusJob.findMany({ select: { company: true, role: true } });
    const offKeys = new Set(existingOff.map((j) => `${j.company}|${j.role}`));
    const offToInsert = offCampusDefs.filter((j) => !offKeys.has(`${j.company}|${j.role}`));
    if (offToInsert.length > 0) {
        await prisma.offCampusJob.createMany({ data: offToInsert });
    }

    // Raw Job Posting staging buffer samples (for Agent endpoints testing)
    if ((await prisma.rawJobPosting.count()) === 0) {
        await prisma.rawJobPosting.createMany({
            data: [
                { source: "Greenhouse", status: "PENDING", rawPayload: { company: "Stripe", title: "Software Engineer, New Grad", location: "Bengaluru", url: "https://stripe.com/jobs" } },
                { source: "Wellfound", status: "PENDING", rawPayload: { company: "Linear", title: "Frontend Engineer Intern", location: "Remote", url: "https://linear.app/careers" } },
                { source: "LinkedIn", status: "REJECTED", errorLog: "Non-tech role: BPO Sales Associate", rawPayload: { title: "Sales Associate" } },
            ],
        });
    }

    // =========================================================================
    // 7. COURSES (All 12 exact frontend COURSES_DATA items)
    // =========================================================================
    const courseDefs = [
        { slug: "fullstack-nextjs-distributed-systems", title: "Learn React & Next.js Distributed Web Applications", category: "FULLSTACK", overview: "Master React Server Components, Next.js 14 App Router, Prisma ORM, and high-performance server-side rendering for campus placement capstones.", thumbnailUrl: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=800&q=80", skills: ["React", "Next.js", "TypeScript", "Prisma", "PostgreSQL", "Redis"], rating: 5.0, reviewCount: 142, lessonsCount: 8, studentsCount: 79, labHours: 48 },
        { slug: "python-data-visualization-ml", title: "Learning Python for Data Visualization & Neural Nets", category: "AIML", overview: "Statistical analysis, NumPy, Pandas, Matplotlib, Seaborn, and PyTorch deep neural network visualization pipelines.", thumbnailUrl: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=800&q=80", skills: ["Python", "NumPy", "Pandas", "PyTorch", "Machine Learning"], rating: 5.0, reviewCount: 98, lessonsCount: 5, studentsCount: 56, labHours: 42 },
        { slug: "cloud-native-kubernetes-devops", title: "Cloud Native Kubernetes from Scratch to Advance", category: "DEVOPS", overview: "Production Docker containerization, Kubernetes orchestration, Helm packaging, and Prometheus cluster observability.", thumbnailUrl: "https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=800&q=80", skills: ["Docker", "Kubernetes", "Linux", "Helm", "Prometheus", "ArgoCD"], rating: 5.0, reviewCount: 210, lessonsCount: 3, studentsCount: 46, labHours: 52 },
        { slug: "complete-web-design-development", title: "Complete Modern Web Design & Front-End Engineering", category: "FRONTEND", overview: "Design systems, Figma auto-layouts, micro-interactions, responsive CSS Grid, and zero-slop component libraries.", thumbnailUrl: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=800&q=80", skills: ["HTML", "CSS", "Tailwind", "React", "TypeScript", "Figma"], rating: 5.0, reviewCount: 185, lessonsCount: 2, studentsCount: 49, labHours: 40 },
        { slug: "dsa-mastery-cpp-interviews", title: "Data Structures & Algorithms in C++ for FAANG", category: "DSA", overview: "C++ STL, dynamic programming, monotonic stacks, graph theory (Dijkstra, Tarjan), and placement coding contest defense.", thumbnailUrl: "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=800&q=80", skills: ["C++", "DSA", "Algorithms", "LeetCode", "Dynamic Programming"], rating: 5.0, reviewCount: 340, lessonsCount: 3, studentsCount: 11, labHours: 64 },
        { slug: "seven-steps-system-design-power-tips", title: "7 Steps To Distributed System Design & Scalability", category: "SYSTEMS", overview: "CAP theorem, consistent hashing, message brokers (Kafka/RabbitMQ), database sharding, and real-time distributed feeds.", thumbnailUrl: "https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=800&q=80", skills: ["System Design", "Kafka", "Redis", "Sharding", "Microservices"], rating: 5.0, reviewCount: 164, lessonsCount: 2, studentsCount: 23, labHours: 40 },
        { slug: "golang-high-concurrency-microservices", title: "High-Concurrency Golang Backend & API Gateways", category: "BACKEND", overview: "Goroutines, channels, mutexes, memory profiling with pprof, Gin framework, and high-throughput zero-allocation network services.", thumbnailUrl: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80", skills: ["Go", "gRPC", "PostgreSQL", "Docker", "Microservices"], rating: 5.0, reviewCount: 112, lessonsCount: 1, studentsCount: 96, labHours: 38 },
        { slug: "real-life-data-engineering-spark", title: "Real-Life Big Data Pipelines & Snowflake Warehousing", category: "AIML", overview: "Apache Spark distributed transformations, PySpark DataFrame execution plans, DBT models, and Snowflake star schemas.", thumbnailUrl: "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=800&q=80", skills: ["PostgreSQL", "PySpark", "Airflow", "Snowflake", "AWS"], rating: 5.0, reviewCount: 88, lessonsCount: 7, studentsCount: 56, labHours: 44 },
        { slug: "cybersecurity-penetration-testing", title: "Offensive Cybersecurity, Pen-Testing & Threat Modeling", category: "SECURITY", overview: "OWASP Top 10 vulnerabilities, network traffic analysis with Wireshark, Metasploit exploitation, and Linux privilege escalation.", thumbnailUrl: "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80", skills: ["Security", "OWASP", "Linux", "Wireshark", "Networking"], rating: 5.0, reviewCount: 95, lessonsCount: 3, studentsCount: 53, labHours: 36 },
        { slug: "react-native-ios-android-mobile", title: "React Native & Expo for iOS & Android Mobile Apps", category: "MOBILE", overview: "Expo Router, native device sensors, SQLite offline synchronization, Reanimated 3 gesture animations, and app store publishing.", thumbnailUrl: "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=800&q=80", skills: ["React Native", "TypeScript", "Expo", "SQLite"], rating: 5.0, reviewCount: 130, lessonsCount: 2, studentsCount: 82, labHours: 36 },
        { slug: "aws-cloud-architect-devops", title: "AWS Certified Solutions Architect & Terraform Cloud", category: "DEVOPS", overview: "VPC subnets, internet gateways, EC2 autoscaling, S3 lifecycle rules, IAM security policies, and Terraform Infrastructure as Code.", thumbnailUrl: "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=80", skills: ["AWS", "Terraform", "Docker", "Networking", "CI/CD"], rating: 5.0, reviewCount: 175, lessonsCount: 1, studentsCount: 86, labHours: 45 },
        { slug: "spring-boot-enterprise-microservices", title: "Enterprise Java Spring Boot 3 & Kafka Microservices", category: "BACKEND", overview: "Spring Boot 3, Java 21 Virtual Threads, Spring Security 6 with OAuth2, Hibernate 6 JPA, and high-performance Kafka messaging.", thumbnailUrl: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=800&q=80", skills: ["Java", "Spring Boot", "Kafka", "PostgreSQL", "Microservices"], rating: 5.0, reviewCount: 154, lessonsCount: 1, studentsCount: 96, labHours: 44 },
    ];
    for (const c of courseDefs) {
        await prisma.course.upsert({
            where: { slug: c.slug },
            create: c,
            update: {
                title: c.title,
                category: c.category,
                overview: c.overview,
                thumbnailUrl: c.thumbnailUrl,
                skills: c.skills,
                rating: c.rating,
                reviewCount: c.reviewCount,
                lessonsCount: c.lessonsCount,
                studentsCount: c.studentsCount,
                labHours: c.labHours,
            },
        });
    }

    // =========================================================================
    // 8. FEED POSTS (All 4 exact frontend posts) + CAMPUS SIGNALS
    // =========================================================================
    if ((await prisma.post.count()) === 0) {
        await prisma.post.createMany({
            data: [
                {
                    userId: staffUsers["dean.academics@kiet.edu"].id,
                    type: "DEAN_NOTICE",
                    content: "Mandatory Briefing on Smart India Hackathon (SIH 2026) internal college evaluations scheduled for Friday 2:00 PM at Main Auditorium. All 1st–4th year teams must link their verified GitHub repository on the portal before Thursday midnight.",
                    hashtags: ["SIH2026", "KIETAcademics", "Hackathon"],
                    isPinned: true,
                },
                {
                    userId: arpitUser.id,
                    type: "PROJECT_SHOWCASE",
                    content: "Deployed KubePay to production. Microservices payment gateway on AWS EKS with Argo Rollouts and double-entry ledger. Passed k6 load tests at 1.2k RPS with zero-downtime canary updates.",
                    hashtags: ["Kubernetes", "DevOps", "EKS", "Go", "Microservices"],
                    imageUrl: "/feed_post_art.jpg",
                    imageTag: "EKS Production Architecture",
                    projectRepo: "https://github.com/arpit/kubepay",
                    projectUrl: "https://kubepay.example.com",
                    projectStack: ["Go", "Node.js", "PostgreSQL", "Docker", "K8s"],
                    projectStars: 38,
                    isPinned: false,
                },
                {
                    userId: staffUsers["tpo@kiet.edu"].id,
                    type: "PLACEMENT_UPDATE",
                    content: "Placement Update: Amazon India SDE Intern Drive 2026 shortlisting released for KIET CSE/IT. Pre-placement talk tomorrow at 10:30 AM in Audi-2. Ensure proof-of-work profiles are up to date.",
                    hashtags: ["PlacementDrive", "Amazon", "CampusRecruitment", "KIET2026"],
                    isPinned: false,
                },
                {
                    userId: snehaUser ? snehaUser.id : arpitUser.id,
                    type: "HACKATHON_WIN",
                    content: "Team Innogeeks secured 1st Runner Up at the North India Hackathon 2026. Built an automated real-time anti-cheat proctoring model in 36 hours. Thanks to our faculty mentors for the guidance.",
                    hashtags: ["Hackathon", "Innogeeks", "ComputerVision", "KIETBuilders"],
                    isPinned: false,
                },
            ],
        });
    }

    if ((await prisma.campusSignal.count()) === 0) {
        await prisma.campusSignal.createMany({
            data: [
                { title: "Microsoft SDE-1 OA shortlist announced", category: "CRPC", timeText: "15m ago", linkUrl: "/jobs" },
                { title: "Nightly Coding Leaderboard updated (7:45 AM IST)", category: "RANKINGS", timeText: "1h ago", linkUrl: "/rankings" },
                { title: "20 verified alumni open for mentorship", category: "ALUMNI", timeText: "2h ago", linkUrl: "/alumni" },
                { title: "12 free curated learning roadmaps live", category: "COURSES", timeText: "3h ago", linkUrl: "/courses" },
                { title: "SIH 2026 internal briefing Friday 2 PM", category: "ACADEMIC", timeText: "5h ago", linkUrl: "/feed" },
            ],
        });
    }

    // =========================================================================
    // 9. RECOMPUTE REAL LEADERBOARD RANKS ATOMICALLY
    // =========================================================================
    const rankSummary = await recomputeAllRanks();

    const [
        userCount,
        studentCount,
        alumniCount,
        driveCount,
        offCount,
        courseCount,
        postCount,
        statsCount,
    ] = await Promise.all([
        prisma.user.count(),
        prisma.student.count(),
        prisma.alumniDirectory.count(),
        prisma.jobDrive.count(),
        prisma.offCampusJob.count(),
        prisma.course.count(),
        prisma.post.count(),
        prisma.studentStats.count(),
    ]);

    console.log("==================================================");
    console.log("Seed completed successfully!");
    console.log({
        users: userCount,
        students: studentCount,
        studentStats: statsCount,
        alumni: alumniCount,
        jobDrives: driveCount,
        offCampusJobs: offCount,
        courses: courseCount,
        posts: postCount,
        rankSummary,
    });
    console.log("Default logins (password: Password@123):");
    console.log("  Student (Arpit): arpit.prajapati@kiet.edu");
    console.log("  Admin:           admin@kiet.edu");
    console.log("  TPO:             tpo@kiet.edu");
    console.log("  Dean:            dean.academics@kiet.edu");
    console.log("==================================================");
}

main()
    .catch((err) => {
        console.error("Seed error:", err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
