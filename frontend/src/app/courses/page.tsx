'use client';

import { useState, useMemo, useEffect } from 'react';
import { CourseHeroBanner } from '@/components/courses/CourseHeroBanner';
import { CourseFilterBar, COURSE_CATEGORIES } from '@/components/courses/CourseFilterBar';
import { CourseCard } from '@/components/courses/CourseCard';
import { CourseGatekeeperModal } from '@/components/courses/CourseGatekeeperModal';
import { COURSES_DATA, CourseItem } from '@/components/courses/coursesData';
import { fetchCoursesList, fetchRecommendedCourses, type BackendCourse } from '@/lib/api';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

function mapBackendCourse(c: BackendCourse): CourseItem {
  const validCat = ['FULLSTACK', 'DEVOPS', 'DSA', 'AIML', 'SYSTEMS', 'SECURITY', 'MOBILE'].includes(c.category)
    ? (c.category as CourseItem['category'])
    : 'FULLSTACK';
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    category: validCat,
    categoryLabel: c.category,
    priceTag: 'Free · Open Roadmap',
    priceType: 'free',
    thumbnailUrl: c.thumbnailUrl || COURSES_DATA[0].thumbnailUrl,
    mentor: COURSES_DATA[0].mentor,
    rating: c.rating,
    reviewCount: c.reviewCount,
    lessonsCount: c.lessonsCount,
    studentsCount: c.studentsCount,
    viewsCount: `${Math.max(1, Math.round(c.studentsCount * 2.4))}K`,
    labHours: c.labHours,
    currentPhase: 'BEGINNER',
    overview: c.overview,
    phases: COURSES_DATA[0].phases,
    tpoPartner: 'Open Curated Track',
    isRecommended: c.isRecommended,
    matchScore: c.matchScore,
    matchReason: c.matchReason,
  };
}

export default function CoursesPage() {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<string>('default');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedCourse, setSelectedCourse] = useState<CourseItem | null>(null);
  const [isRecommendedOnly, setIsRecommendedOnly] = useState<boolean>(false);
  const [liveCourses, setLiveCourses] = useState<CourseItem[] | null>(null);
  const [liveRecommended, setLiveRecommended] = useState<CourseItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [allRes, recRes] = await Promise.all([
        fetchCoursesList({ limit: 50 }),
        fetchRecommendedCourses(),
      ]);
      if (cancelled) return;
      if (allRes?.success && Array.isArray(allRes.data) && allRes.data.length > 0) {
        setLiveCourses(allRes.data.map(mapBackendCourse));
      }
      if (recRes?.success && Array.isArray(recRes.data) && recRes.data.length > 0) {
        setLiveRecommended(recRes.data.map(mapBackendCourse));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const category = new URLSearchParams(window.location.search).get('category');
    if (category && COURSE_CATEGORIES.some((option) => option.id === category.toUpperCase())) {
      setSelectedCategory(category.toUpperCase());
      setCurrentPage(1);
    }
  }, []);

  const baseCourses = liveCourses ?? COURSES_DATA;

  // Filter & Sort Logic
  const filteredCourses = useMemo(() => {
    let list = [...(isRecommendedOnly && liveRecommended ? liveRecommended : baseCourses)];

    // Filter by Recommended (fallback mode when backend is offline)
    if (isRecommendedOnly && !liveRecommended) {
      list = list.filter(
        (c) =>
          c.slug.includes('kubernetes') ||
          c.slug.includes('nextjs') ||
          c.slug.includes('postgresql') ||
          c.slug.includes('python') ||
          c.category === 'DEVOPS' ||
          c.category === 'FULLSTACK'
      );
    }

    // Filter by Category
    if (selectedCategory !== 'ALL') {
      list = list.filter(
        (c) =>
          c.category === selectedCategory ||
          c.categoryLabel.toLowerCase() === selectedCategory.toLowerCase()
      );
    }

    // Sort
    if (sortBy === 'rating') {
      list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    } else if (sortBy === 'enrolled') {
      list.sort((a, b) => b.studentsCount - a.studentsCount);
    } else if (sortBy === 'placement') {
      list.sort((a, b) => b.labHours - a.labHours);
    }

    return list;
  }, [baseCourses, liveRecommended, selectedCategory, sortBy, isRecommendedOnly]);

  // Pagination (8 or 12 per page)
  const itemsPerPage = 12;
  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / itemsPerPage));
  const displayedCourses = filteredCourses.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink font-sans transition-colors selection:bg-[#0969da]/20 selection:text-[#0969da]">
      <CourseHeroBanner
        courseCount={baseCourses.length}
        categoryCount={COURSE_CATEGORIES.length - 1}
      />

      {/* 4. Main Course Catalog Section */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pb-20">
        {/* Controls Toolbar & Category Filter Tabs */}
        <CourseFilterBar
          viewMode={viewMode}
          setViewMode={setViewMode}
          selectedCategory={selectedCategory}
          setSelectedCategory={(cat) => {
            setSelectedCategory(cat);
            setCurrentPage(1);
          }}
          courseCount={filteredCourses.length}
          sortBy={sortBy}
          setSortBy={setSortBy}
          isRecommendedOnly={isRecommendedOnly}
          onToggleRecommended={() => {
            setIsRecommendedOnly((prev) => !prev);
            setCurrentPage(1);
          }}
        />

        {/* Course Cards Container */}
        <div className="mt-8">
          {displayedCourses.length === 0 ? (
            <div className="py-20 text-center rounded-2xl bg-surface2 border border-line">
              <p className="text-sm font-bold text-muted">
                No courses found in category &quot;{selectedCategory}&quot;.
              </p>
              <button
                onClick={() => setSelectedCategory('ALL')}
                className="mt-3 text-xs font-black text-[#0969da] hover:underline cursor-pointer"
              >
                View All Courses
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* Aduki 4-Column Responsive Grid */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {displayedCourses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  viewMode="grid"
                  onSelect={setSelectedCourse}
                />
              ))}
            </div>
          ) : (
            /* List Mode */
            <div className="space-y-4">
              {displayedCourses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  viewMode="list"
                  onSelect={setSelectedCourse}
                />
              ))}
            </div>
          )}
        </div>

        {/* 5. Aduki Pagination Controls */}
        <div className="mt-14 flex items-center justify-center gap-2">
          <button
            onClick={() => setCurrentPage(1)}
            className={cn(
              'h-9 w-9 rounded-md text-xs font-black transition-all cursor-pointer flex items-center justify-center',
              currentPage === 1
                ? 'bg-[#1f883d] text-white shadow-xs'
                : 'border border-line text-ink hover:border-[#8c959f] hover:bg-surface2'
            )}
          >
            1
          </button>

          <button
            onClick={() => setCurrentPage(2)}
            className={cn(
              'h-9 w-9 rounded-md text-xs font-black transition-all cursor-pointer flex items-center justify-center',
              currentPage === 2
                ? 'bg-[#1f883d] text-white shadow-xs'
                : 'border border-line text-ink hover:border-[#8c959f] hover:bg-surface2'
            )}
          >
            2
          </button>

          <button
            onClick={() => setCurrentPage((p) => Math.min(2, p + 1))}
            className="h-9 px-4 rounded-md border border-line text-xs font-black text-ink hover:border-[#8c959f] hover:bg-surface2 transition-all flex items-center gap-1 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </main>

      {/* 6. Interactive 3-Phase Gatekeeper Modal */}
      <CourseGatekeeperModal
        course={selectedCourse}
        onClose={() => setSelectedCourse(null)}
      />
    </div>
  );
}
