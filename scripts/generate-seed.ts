/**
 * Generates database/seed.sql with realistic demo data.
 * Run:  npx tsx scripts/generate-seed.ts
 *
 * Demo credentials (also listed in README.md):
 *   Administrator : admin@launchpad.app / Admin@12345
 *   Students      : <name>@student.nuist.edu.cn / Student@12345
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hashPassword } from '../backend/src/lib/password';

function q(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

const users = [
  { id: 1, name: 'Dr. Maya Chen', email: 'admin@launchpad.app', role: 'admin', major: 'Innovation Programs', bio: 'Director of the campus incubator. I support student founders from first idea to launch.', created: '2026-08-01T02:00:00.000Z' },
  { id: 2, name: 'Rakib Nur Alam', email: 'rakib@student.nuist.edu.cn', role: 'student', major: 'Software Engineering', bio: 'Full-stack developer who enjoys TypeScript, Cloudflare and turning campus problems into products.', created: '2026-08-20T03:10:00.000Z' },
  { id: 3, name: 'Md Nahidul Islam', email: 'nahidul@student.nuist.edu.cn', role: 'student', major: 'Computer Science', bio: 'Backend engineer in training. Interested in APIs, databases and applied AI for education.', created: '2026-08-21T04:20:00.000Z' },
  { id: 4, name: 'Jafor Abdullah Bin', email: 'jafor@student.nuist.edu.cn', role: 'student', major: 'Software Engineering', bio: 'Mobile developer focused on accessibility and products that keep students safe.', created: '2026-08-22T05:30:00.000Z' },
  { id: 5, name: 'T M Fahim Faisal', email: 'fahim@student.nuist.edu.cn', role: 'student', major: 'Data Science', bio: 'Data enthusiast who likes tidy datasets, clear charts and student-led research.', created: '2026-08-23T06:40:00.000Z' },
  { id: 6, name: 'Aisha Patel', email: 'aisha@student.nuist.edu.cn', role: 'student', major: 'Business Analytics', bio: 'Community builder interested in sustainable food systems and social enterprises.', created: '2026-09-01T02:15:00.000Z' },
  { id: 7, name: 'Lina Wang', email: 'lina@student.nuist.edu.cn', role: 'student', major: 'Digital Media', bio: 'Product designer and frontend learner. I prototype fast and test with real students.', created: '2026-09-02T03:25:00.000Z' },
  { id: 8, name: 'Omar Hassan', email: 'omar@student.nuist.edu.cn', role: 'student', major: 'Environmental Engineering', bio: 'Sustainability nerd working on campus mobility, air quality and IoT sensing.', created: '2026-09-03T04:35:00.000Z' },
  { id: 9, name: 'Mei Lin', email: 'mei@student.nuist.edu.cn', role: 'student', major: 'Industrial Design', bio: 'Designer who cares about calm, humane technology and thoughtful onboarding.', created: '2026-09-04T05:45:00.000Z' },
] as const;

const categories = [
  { id: 1, name: 'AI & Data', color: '#4F46E5', description: 'Applied machine learning, automation and data-driven tools.' },
  { id: 2, name: 'Web & Mobile', color: '#0EA5E9', description: 'Web, mobile and cloud-native products for everyday use.' },
  { id: 3, name: 'Sustainability', color: '#10B981', description: 'Climate, circular economy and greener campus ideas.' },
  { id: 4, name: 'EdTech', color: '#F59E0B', description: 'Learning tools for students, tutors and teachers.' },
  { id: 5, name: 'Health & Wellbeing', color: '#EF4444', description: 'Mental health, fitness and balanced student life.' },
  { id: 6, name: 'FinTech', color: '#8B5CF6', description: 'Personal finance, funding and smarter spending.' },
  { id: 7, name: 'Campus Life', color: '#EC4899', description: 'Services that improve everyday life on campus.' },
  { id: 8, name: 'Social Impact', color: '#14B8A6', description: 'Accessibility, inclusion and community-led projects.' },
] as const;

const tags = ['TypeScript', 'React', 'Cloudflare', 'AI', 'Python', 'Flutter', 'UI/UX', 'Accessibility', 'IoT', 'Sustainability', 'EdTech', 'FinTech', 'Open Source', 'Mobile', 'Data', 'Social Impact', 'Health'];

const projects = [
  {
    id: 1, title: 'CampusLoop — Textbook Recommerce', owner: 2, category: 3, status: 'building', teamSize: 6, seeking: 1, featured: 1,
    summary: 'A peer-to-peer marketplace that keeps used textbooks circulating inside the campus.',
    description: "Every semester students spend hundreds of yuan on textbooks they use for eight weeks, while last year's editions sit unused on their shelves. CampusLoop is a student-run recommerce platform that lets students list, search and trade used textbooks within their own university. Listings are organised by course code, so buyers see exactly which edition a course requires. The team is building a trust layer with student-ID verification, in-app messaging and a pickup-point map across campus. Our goal is simple: make the second-hand option the easiest option. We are looking for a frontend developer and a campus ambassador to run the first pilot with three departments.",
    tags: ['React', 'TypeScript', 'Cloudflare', 'Sustainability'], repo: 'https://github.com/launchpad-demo/campusloop', demo: 'https://campusloop.example.com', created: '2026-10-20T08:15:00.000Z', updated: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 2, title: 'StudyBuddy AI', owner: 3, category: 4, status: 'building', teamSize: 8, seeking: 1, featured: 0,
    summary: 'An AI study companion that turns past papers and lecture notes into personalised practice.',
    description: "Students often revise from scattered PDFs, screenshots and group-chat messages. StudyBuddy AI collects past exam papers and lecture notes into one course workspace, then generates short practice quizzes that explain each answer with a citation to the original page. A weekly study plan adapts to the topics a student keeps getting wrong. The project is currently in beta with two computer-science courses. We are seeking a data engineer to help clean the question bank and a UX writer to refine quiz explanations. Everything runs on a privacy-first design: notes stay inside the student's course workspace and are never shared without permission.",
    tags: ['AI', 'Python', 'React', 'EdTech'], repo: 'https://github.com/launchpad-demo/studybuddy-ai', demo: null, created: '2026-10-28T10:40:00.000Z', updated: '2026-12-16T07:30:00.000Z',
  },
  {
    id: 3, title: 'GreenRoute', owner: 8, category: 3, status: 'launched', teamSize: 5, seeking: 0, featured: 1,
    summary: 'A campus mobility app that shows the lowest-emission route between classes, dorms and transit stops.',
    description: 'GreenRoute helps students and staff choose greener ways to move around campus. The app combines real-time shuttle positions, air-quality readings from low-cost IoT sensors and walking or cycling estimates to recommend the route with the smallest carbon footprint. A dashboard shows the CO2 saved by the campus community each week, and the sustainability office uses anonymised aggregate data to plan new bike racks and shuttle stops. GreenRoute launched in November 2026 after a successful pilot with the campus sustainability office and now serves more than 1,200 weekly trips. The team is focused on reliability, accessibility and expanding sensor coverage to the north campus.',
    tags: ['IoT', 'Sustainability', 'Cloudflare', 'Mobile'], repo: 'https://github.com/launchpad-demo/greenroute', demo: 'https://greenroute.example.com', created: '2026-09-12T06:20:00.000Z', updated: '2026-12-05T12:00:00.000Z',
  },
  {
    id: 4, title: 'SafeWalk', owner: 4, category: 8, status: 'idea', teamSize: 5, seeking: 1, featured: 0,
    summary: 'A community-powered night walk companion for students moving across campus after dark.',
    description: 'Late library sessions, evening labs and club rehearsals mean many students cross campus after dark. SafeWalk is a simple mobile tool that lets a student share a live walk with trusted friends, request a walking buddy who is heading the same way, and reach campus security with one tap. Blue-light emergency points are mapped and verified by students. The idea came from a design sprint on student safety and is currently in the discovery phase: the team is interviewing 25 night-shift students before designing the SOS flow. We are looking for a community researcher and a Flutter developer who cares about inclusive, low-bandwidth design.',
    tags: ['Flutter', 'UI/UX', 'Accessibility', 'Mobile'], repo: null, demo: null, created: '2026-12-05T13:05:00.000Z', updated: '2026-12-19T08:00:00.000Z',
  },
  {
    id: 5, title: 'PlateShare', owner: 6, category: 3, status: 'building', teamSize: 6, seeking: 1, featured: 0,
    summary: 'A meal-rescue network connecting surplus canteen food with students who need it most.',
    description: 'Campus canteens throw away edible meals at the end of every service. PlateShare gives canteen staff a two-tap way to list surplus portions, and lets students reserve them for a small fee or through a donated-meal wallet. Partner outlets get a simple dashboard showing meals rescued and waste reduced, while sponsors can top up the wallet for students facing food insecurity. After two successful pilots, PlateShare is signing five partner canteens and building a live impact dashboard. We are looking for a community lead with ties to canteen managers and a frontend developer to improve the reservation flow.',
    tags: ['React', 'UI/UX', 'Sustainability', 'Social Impact'], repo: 'https://github.com/launchpad-demo/plateshare', demo: null, created: '2026-10-15T09:00:00.000Z', updated: '2026-12-14T10:20:00.000Z',
  },
  {
    id: 6, title: 'MindfulMornings', owner: 9, category: 5, status: 'launched', teamSize: 4, seeking: 0, featured: 1,
    summary: 'A 21-day guided morning routine app that helps students start the day with intention.',
    description: 'MindfulMornings turns scattered wellbeing advice into a gentle 21-day morning routine. Each day offers a five-minute activity: a breathing exercise, a short journal prompt, a stretch or a screen-free breakfast challenge. Students choose a reminder time that fits their timetable, track streaks without pressure, and reflect on how their mornings feel. The app launched in November 2026 and reached 500 active students within a month. A university counselling team reviewed the content for safety and tone. Next, the team plans to add sleep insights and a student-ambassador programme across faculties.',
    tags: ['Mobile', 'Flutter', 'UI/UX', 'Health'], repo: 'https://github.com/launchpad-demo/mindful-mornings', demo: 'https://mindfulmornings.example.com', created: '2026-08-25T07:30:00.000Z', updated: '2026-12-08T06:45:00.000Z',
  },
  {
    id: 7, title: 'MicroGrant Finder', owner: 5, category: 6, status: 'idea', teamSize: 5, seeking: 1, featured: 0,
    summary: 'A curated matching engine that helps student founders find small grants, prizes and seed funds.',
    description: 'Thousands of yuan in small grants, competition prizes and seed funds are announced every semester, yet most students never hear about them in time. MicroGrant Finder collects these opportunities into one searchable catalogue, tags each one by eligibility, deadline and topic, and matches students with funding they can actually apply for. A checklist helps applicants prepare documents before the deadline, and verified alumni can share tips from successful applications. The team is validating demand with 30 student founders and cataloguing the first 40 opportunities. We are looking for a data-minded teammate to maintain the opportunity database.',
    tags: ['AI', 'FinTech', 'Data', 'Python'], repo: null, demo: null, created: '2026-12-01T11:10:00.000Z', updated: '2026-12-20T09:15:00.000Z',
  },
  {
    id: 8, title: 'SkillSwap', owner: 7, category: 7, status: 'building', teamSize: 8, seeking: 1, featured: 0,
    summary: 'A peer-learning exchange where students trade skills, from coding to public speaking, one hour at a time.',
    description: 'SkillSwap lets students teach what they know and learn what they need without spending money. A student might swap an hour of Python tutoring for an hour of presentation coaching. The platform matches learners and mentors by skill, availability and preferred language, then schedules a meet-up in a campus study room. After each swap, both sides leave a short review and earn reputation badges. The web MVP is live and the team is adding reputation, a fair-swap queue and a monthly swap fair in the library. We seek a community manager and a backend developer to help with scheduling and notifications.',
    tags: ['React', 'TypeScript', 'Cloudflare', 'UI/UX'], repo: 'https://github.com/launchpad-demo/skillswap', demo: 'https://skillswap.example.com', created: '2026-10-08T12:00:00.000Z', updated: '2026-12-15T13:30:00.000Z',
  },
  {
    id: 9, title: 'LabLink', owner: 5, category: 4, status: 'idea', teamSize: 6, seeking: 1, featured: 0,
    summary: 'A shared-equipment calendar that helps labs lend idle instruments and kits to student teams.',
    description: 'Many student project teams need expensive lab equipment for only a few days, while departmental labs leave the same instruments idle between experiments. LabLink is a borrowing calendar where lab managers publish available time slots and student teams request a booking with a short project note. Approval, pickup and return are tracked in one place, and overdue reminders keep the queue moving. The concept is being validated with 80 engineering students and two teaching labs before building the first pilot. We are looking for a lab liaison and a backend developer interested in scheduling algorithms.',
    tags: ['Cloudflare', 'React', 'Data', 'EdTech'], repo: null, demo: null, created: '2026-12-12T08:45:00.000Z', updated: '2026-12-21T06:00:00.000Z',
  },
  {
    id: 10, title: 'QuietCampus', owner: 4, category: 7, status: 'building', teamSize: 5, seeking: 1, featured: 0,
    summary: 'A live study-space finder that shows which library seats, rooms and cafes are quiet and free right now.',
    description: 'Finding a quiet seat during exam week should not require walking through four buildings. QuietCampus combines student check-ins, anonymous door counters and a light IoT sensor for noise level to show live availability in libraries, study rooms and campus cafes. Students can filter by noise level, power sockets and group size, and reserve a seat for up to two hours. The first live occupancy map launched in December 2026, and the team is now integrating IoT door counters in two libraries. We are looking for a hardware-savvy teammate to help calibrate the sensors and a designer to refine the map.',
    tags: ['Flutter', 'IoT', 'Mobile', 'Cloudflare'], repo: 'https://github.com/launchpad-demo/quietcampus', demo: 'https://quietcampus.example.com', created: '2026-11-01T14:20:00.000Z', updated: '2026-12-19T11:45:00.000Z',
  },
] as const;

// [projectId, userId, roleTitle, joinedIso]
const members: Array<[number, number, string, string]> = [
  [1, 2, 'Founder', '2026-10-20T08:15:00.000Z'], [1, 6, 'Business Lead', '2026-11-02T09:00:00.000Z'], [1, 9, 'Product Designer', '2026-11-09T10:30:00.000Z'],
  [2, 3, 'Founder', '2026-10-28T10:40:00.000Z'], [2, 9, 'Learning Designer', '2026-11-06T11:00:00.000Z'],
  [3, 8, 'Founder', '2026-09-12T06:20:00.000Z'], [3, 7, 'Frontend Developer', '2026-09-20T08:00:00.000Z'], [3, 5, 'Data Engineer', '2026-09-28T09:15:00.000Z'], [3, 2, 'Backend Developer', '2026-10-04T10:00:00.000Z'],
  [4, 4, 'Founder', '2026-12-05T13:05:00.000Z'],
  [5, 6, 'Founder', '2026-10-15T09:00:00.000Z'], [5, 5, 'Community Lead', '2026-10-24T09:30:00.000Z'],
  [6, 9, 'Founder', '2026-08-25T07:30:00.000Z'], [6, 7, 'Content Lead', '2026-09-01T08:10:00.000Z'], [6, 2, 'Developer', '2026-09-08T09:20:00.000Z'],
  [7, 5, 'Founder', '2026-12-01T11:10:00.000Z'],
  [8, 7, 'Founder', '2026-10-08T12:00:00.000Z'], [8, 3, 'Backend Developer', '2026-10-11T09:00:00.000Z'], [8, 4, 'Frontend Developer', '2026-10-14T10:00:00.000Z'], [8, 5, 'Community Manager', '2026-10-12T10:00:00.000Z'],
  [9, 5, 'Founder', '2026-12-12T08:45:00.000Z'], [9, 8, 'Advisor', '2026-12-14T09:00:00.000Z'],
  [10, 4, 'Founder', '2026-11-01T14:20:00.000Z'], [10, 9, 'Design Lead', '2026-11-05T09:00:00.000Z'], [10, 3, 'IoT Engineer', '2026-11-20T09:00:00.000Z'],
];

// [projectId, title, description, dueDate, status, createdBy, completedAt]
const milestones: Array<[number, string, string, string, string, number, string | null]> = [
  [1, 'Validate demand with 60 student surveys', 'Collect price sensitivity, favourite course codes and trust concerns from undergraduates.', '2026-11-10', 'completed', 2, '2026-11-09T15:00:00.000Z'],
  [1, 'Launch MVP listing flow', 'Students can create, edit and search textbook listings with course-code filters.', '2026-12-01', 'completed', 2, '2026-11-30T12:20:00.000Z'],
  [1, 'Pilot with 3 campus bookstores', 'Agree on consignment rules and pickup points with three on-campus bookstores.', '2026-12-30', 'in_progress', 2, null],
  [1, 'Public launch at Spring Festival', 'Open registration to all faculties and run a launch booth in the student centre.', '2027-03-15', 'planned', 6, null],

  [2, 'Collect 200 past exam questions', 'Digitise and clean two years of past papers for CS201 and CS305.', '2026-11-28', 'completed', 3, '2026-11-27T10:00:00.000Z'],
  [2, 'Build answer engine with citations', 'Every generated explanation must link back to the source page.', '2027-01-10', 'in_progress', 3, null],
  [2, 'Beta test with 4 study groups', 'Run a two-week trial and measure quiz completion and perceived usefulness.', '2027-02-05', 'planned', 9, null],
  [2, 'Measure learning gains and publish report', 'Compare pre- and post-quiz scores and publish an anonymised summary.', '2027-03-20', 'planned', 3, null],

  [3, 'Map campus shuttle routes', 'Record GPS traces for all three shuttle loops and identify transfer stops.', '2026-09-15', 'completed', 8, '2026-09-14T09:00:00.000Z'],
  [3, 'Deploy 12 IoT air sensors', 'Install low-cost particulate sensors on shuttle stops and library entrances.', '2026-10-10', 'completed', 8, '2026-10-09T11:30:00.000Z'],
  [3, 'Launch mobile app v1.0', 'Release the route planner with live shuttle positions and emission estimates.', '2026-11-20', 'completed', 7, '2026-11-19T08:00:00.000Z'],
  [3, 'Partner with sustainability office', 'Sign a data-sharing agreement for anonymised weekly mobility insights.', '2026-12-05', 'completed', 8, '2026-12-04T10:00:00.000Z'],

  [4, 'Interview 25 night-shift students', 'Understand when, where and why students walk alone after dark.', '2026-12-28', 'in_progress', 4, null],
  [4, 'Design the one-tap SOS flow', 'Co-design with campus security and test with a screen reader.', '2027-01-20', 'planned', 4, null],
  [4, 'Build Flutter prototype', 'Share a live walk with two trusted contacts and map verified blue-light points.', '2027-02-25', 'planned', 4, null],

  [5, 'Map 12 campus kitchens', 'Audit surplus volume and timing across twelve canteen kitchens.', '2026-11-05', 'completed', 6, '2026-11-04T07:00:00.000Z'],
  [5, 'Pilot meal donation workflow', 'Test the two-tap listing and student reservation flow for two weeks.', '2026-12-02', 'completed', 6, '2026-12-01T13:10:00.000Z'],
  [5, 'Sign 5 partner canteens', 'Complete food-safety briefing and onboarding for five canteen teams.', '2027-01-15', 'in_progress', 6, null],
  [5, 'Launch live impact dashboard', 'Show meals rescued, waste reduced and donated-meal wallet balance.', '2027-02-20', 'planned', 5, null],

  [6, 'Design the 21-day habit programme', 'Co-create daily five-minute activities with the counselling team.', '2026-10-01', 'completed', 9, '2026-09-30T09:00:00.000Z'],
  [6, 'Release iOS and Android app', 'Ship onboarding, reminders, journal and streak tracking.', '2026-11-11', 'completed', 9, '2026-11-10T12:00:00.000Z'],
  [6, 'Reach 500 active students', 'Run a launch campaign with student ambassadors across faculties.', '2026-12-08', 'completed', 7, '2026-12-07T10:30:00.000Z'],

  [7, 'Interview 30 student founders', 'Learn which costs and deadlines stop students from applying for funding.', '2026-12-10', 'completed', 5, '2026-12-09T09:40:00.000Z'],
  [7, 'Catalogue 40 micro-grants', 'Verify eligibility, amounts and deadlines for forty open opportunities.', '2027-01-12', 'in_progress', 5, null],
  [7, 'Launch the matching engine', 'Match students to opportunities by stage, topic and eligibility.', '2027-02-18', 'planned', 5, null],

  [8, 'Prototype skill-matching survey', 'Test a short questionnaire that pairs skill offers with requests.', '2026-11-08', 'completed', 7, '2026-11-07T08:00:00.000Z'],
  [8, 'Launch the web MVP', 'Publish profiles, skill listings and swap requests on the web.', '2026-12-04', 'completed', 7, '2026-12-03T14:00:00.000Z'],
  [8, 'Add reputation and badges', 'Let both sides review a swap and earn fair-swap badges.', '2027-01-05', 'in_progress', 3, null],
  [8, 'Host the first swap fair', 'Run a live skill-swap event in the library with 40 students.', '2027-02-14', 'planned', 5, null],

  [9, 'Survey 80 lab students', 'Measure how often teams need equipment they cannot access.', '2026-12-29', 'in_progress', 5, null],
  [9, 'Design the borrowing model', 'Define booking rules, deposits, approvals and overdue reminders.', '2027-01-25', 'planned', 8, null],
  [9, 'Pilot with two teaching labs', 'Run a four-week pilot with two departments and collect feedback.', '2027-03-01', 'planned', 5, null],

  [10, 'Audit 30 study spaces', 'Record noise, socket availability and capacity in 30 campus spaces.', '2026-11-18', 'completed', 4, '2026-11-17T10:00:00.000Z'],
  [10, 'Launch the live occupancy map', 'Ship the map with student check-ins and opening hours.', '2026-12-09', 'completed', 9, '2026-12-08T09:00:00.000Z'],
  [10, 'Integrate IoT door counters', 'Install and calibrate counters at two library entrances.', '2027-01-18', 'in_progress', 3, null],
  [10, 'Add two-hour seat booking', 'Allow students to reserve a seat for up to two hours.', '2027-02-22', 'planned', 4, null],
];

// [projectId, authorId, body, rating, createdIso]
const feedback: Array<[number, number, string, number, string]> = [
  [1, 7, 'The course-code search is exactly what I needed last semester. I would love a wishlist alert when a required edition is listed.', 5, '2026-12-02T09:10:00.000Z'],
  [1, 8, 'Clear problem and a realistic pilot plan. Sharing pickup points could be a key trust feature.', 4, '2026-12-06T10:20:00.000Z'],
  [1, 3, 'Great start! The listing form felt quick. Consider adding a condition scale for buyers.', 4, '2026-12-11T11:30:00.000Z'],
  [2, 2, 'The citation-on-every-answer idea is strong. It would make the tool trustworthy during revision.', 4, '2026-12-03T08:00:00.000Z'],
  [2, 5, 'I tested the beta with two study groups and the adaptive quiz is genuinely useful.', 5, '2026-12-10T09:15:00.000Z'],
  [2, 6, 'Lovely concept. A shared group plan for study teams could be the next differentiator.', 4, '2026-12-14T10:30:00.000Z'],
  [3, 9, 'The weekly CO2 dashboard is a brilliant way to make savings visible to students.', 5, '2026-11-15T07:45:00.000Z'],
  [3, 4, 'Route recommendations were accurate on my north-campus commute. Offline mode would help.', 4, '2026-11-22T08:50:00.000Z'],
  [3, 1, 'Strong pilot outcomes and a clean impact story. Ready for the incubator showcase.', 5, '2026-12-01T09:00:00.000Z'],
  [4, 6, 'The interview-first approach is right for a safety product. Please co-design with campus security early.', 4, '2026-12-16T12:00:00.000Z'],
  [4, 7, 'Love that low-bandwidth and inclusive design are built in from day one.', 4, '2026-12-19T13:10:00.000Z'],
  [5, 9, 'PlateShare fills a real gap. The donated-meal wallet is my favourite feature.', 5, '2026-11-25T10:00:00.000Z'],
  [5, 3, 'The two-tap listing flow for canteen staff is thoughtful. Excited to see the dashboard.', 4, '2026-12-08T11:20:00.000Z'],
  [6, 6, 'Twenty-one days of tiny habits worked better for me than an ambitious 6 a.m. plan.', 5, '2026-11-28T07:30:00.000Z'],
  [6, 8, 'The tone is calm and supportive. The streak counter never feels like pressure.', 5, '2026-12-05T08:40:00.000Z'],
  [6, 2, 'Clean app and a thoughtful onboarding. Offline reminders made mornings smoother.', 4, '2026-12-09T09:50:00.000Z'],
  [7, 7, 'I found two competitions I had never heard of. The eligibility filter is the hero feature.', 4, '2026-12-15T10:00:00.000Z'],
  [7, 2, 'Brilliant idea. A deadline reminder could save students from missing small grants.', 4, '2026-12-20T11:00:00.000Z'],
  [8, 6, 'I swapped Excel tutoring for poster design and it was the best hour of my week.', 5, '2026-12-07T12:00:00.000Z'],
  [8, 8, 'The fair-swap idea keeps the community balanced. Would love a calendar view.', 4, '2026-12-13T13:00:00.000Z'],
  [9, 4, 'LabLink would solve a real bottleneck for our robotics team. The return reminders are key.', 4, '2026-12-18T14:00:00.000Z'],
  [10, 7, 'I found a quiet seat in 30 seconds during exam week. The noise filter is spot on.', 5, '2026-12-12T10:00:00.000Z'],
  [10, 5, 'Live occupancy is super useful. An Android widget would make it even faster.', 4, '2026-12-17T11:00:00.000Z'],
];

// [userId, projectId, createdIso]
const bookmarks: Array<[number, number, string]> = [
  [3, 1, '2026-10-22T08:00:00.000Z'], [5, 1, '2026-10-25T09:00:00.000Z'], [6, 1, '2026-10-26T10:00:00.000Z'], [7, 1, '2026-11-01T11:00:00.000Z'], [8, 1, '2026-11-05T12:00:00.000Z'], [9, 1, '2026-11-12T13:00:00.000Z'],
  [7, 2, '2026-10-30T08:00:00.000Z'], [8, 2, '2026-11-03T09:00:00.000Z'],
  [2, 3, '2026-09-20T08:00:00.000Z'], [3, 3, '2026-09-25T09:00:00.000Z'], [4, 3, '2026-10-02T10:00:00.000Z'], [5, 3, '2026-10-10T11:00:00.000Z'], [6, 3, '2026-10-18T12:00:00.000Z'], [8, 3, '2026-11-20T13:00:00.000Z'],
  [9, 5, '2026-11-20T08:00:00.000Z'],
  [2, 6, '2026-09-01T08:00:00.000Z'], [3, 6, '2026-09-05T09:00:00.000Z'], [4, 6, '2026-09-12T10:00:00.000Z'], [5, 6, '2026-09-18T11:00:00.000Z'], [6, 6, '2026-09-25T12:00:00.000Z'],
  [2, 8, '2026-10-18T08:00:00.000Z'], [4, 8, '2026-10-20T09:00:00.000Z'], [5, 8, '2026-10-28T10:00:00.000Z'], [6, 8, '2026-11-06T11:00:00.000Z'], [9, 8, '2026-11-14T12:00:00.000Z'],
  [7, 10, '2026-11-10T08:00:00.000Z'], [2, 10, '2026-11-16T09:00:00.000Z'], [3, 10, '2026-12-12T10:00:00.000Z'],
];

// [projectId, applicantId, roleWanted, message, status, reviewedBy, reviewedAt, createdIso, updatedIso]
type ReqSeed = [number, number, string, string, string, number | null, string | null, string, string];
const requests: ReqSeed[] = [
  [2, 5, 'Data Engineer', 'I have cleaned two years of exam questions for the CS department and can help tag them by topic and difficulty.', 'pending', null, null, '2026-12-18T09:30:00.000Z', '2026-12-18T09:30:00.000Z'],
  [4, 6, 'Community Researcher', 'I ran the campus safety survey last semester and would love to run the night-shift interviews with you.', 'pending', null, null, '2026-12-19T11:00:00.000Z', '2026-12-19T11:00:00.000Z'],
  [1, 3, 'Backend Developer', 'I build TypeScript APIs on Cloudflare and can help with listings search and image storage.', 'pending', null, null, '2026-12-20T08:10:00.000Z', '2026-12-20T08:10:00.000Z'],
  [9, 7, 'Product Designer', 'I can design the booking flow and the return reminders for the pilot labs.', 'pending', null, null, '2026-12-21T10:00:00.000Z', '2026-12-21T10:00:00.000Z'],
  [3, 9, 'UI Designer', 'I would love to redesign the route cards and improve accessibility for first-year students.', 'rejected', 8, '2026-11-02T10:00:00.000Z', '2026-10-29T09:00:00.000Z', '2026-11-02T10:00:00.000Z'],
  [6, 4, 'Flutter Developer', 'I can help add offline reminders and a home-screen widget for the 21-day programme.', 'withdrawn', null, null, '2026-09-10T08:00:00.000Z', '2026-09-12T09:00:00.000Z'],
  [8, 5, 'Community Manager', 'I can organise the first swap fair and help match learners with mentors from my tutorial groups.', 'accepted', 7, '2026-10-12T10:00:00.000Z', '2026-10-10T09:00:00.000Z', '2026-10-12T10:00:00.000Z'],
  [10, 3, 'IoT Engineer', 'I have experience with ESP32 door counters and can help calibrate the sensors in both libraries.', 'accepted', 4, '2026-11-20T09:00:00.000Z', '2026-11-18T08:00:00.000Z', '2026-11-20T09:00:00.000Z'],
];

// [userId, action, entityType, entityId, summary, createdIso]
const activities: Array<[number, string, string, number, string, string]> = [
  [9, 'milestone.status_updated', 'milestone', 35, 'Moved "Launch the live occupancy map" to completed', '2026-12-08T09:00:00.000Z'],
  [1, 'project.featured', 'project', 3, 'Featured project "GreenRoute"', '2026-12-09T02:00:00.000Z'],
  [7, 'request.accepted', 'project', 8, 'Accepted T M Fahim Faisal\'s request for "SkillSwap"', '2026-10-12T10:00:00.000Z'],
  [1, 'project.featured', 'project', 6, 'Featured project "MindfulMornings"', '2026-12-10T02:00:00.000Z'],
  [3, 'project.created', 'project', 9, 'Created project "LabLink"', '2026-12-12T08:45:00.000Z'],
  [1, 'project.featured', 'project', 1, 'Featured project "CampusLoop — Textbook Recommerce"', '2026-12-13T02:00:00.000Z'],
  [5, 'feedback.created', 'feedback', 18, 'Left feedback on "MicroGrant Finder"', '2026-12-15T10:00:00.000Z'],
  [5, 'request.created', 'project', 2, 'T M Fahim Faisal applied to join "StudyBuddy AI" as Data Engineer', '2026-12-18T09:30:00.000Z'],
  [6, 'request.created', 'project', 4, 'Aisha Patel applied to join "SafeWalk" as Community Researcher', '2026-12-19T11:00:00.000Z'],
  [3, 'request.created', 'project', 1, 'Md Nahidul Islam applied to join "CampusLoop — Textbook Recommerce" as Backend Developer', '2026-12-20T08:10:00.000Z'],
  [7, 'request.created', 'project', 9, 'Lina Wang applied to join "LabLink" as Product Designer', '2026-12-21T10:00:00.000Z'],
  [2, 'project.updated', 'project', 1, 'Updated project "CampusLoop — Textbook Recommerce"', '2026-12-18T09:00:00.000Z'],
];

async function main() {
  const adminHash = await hashPassword('Admin@12345');
  const studentHashes = await Promise.all(users.filter((u) => u.role === 'student').map((u) => hashPassword('Student@12345')));
  const lines: string[] = [];
  lines.push('-- LaunchPad demo seed data (generated by scripts/generate-seed.ts)');
  lines.push('-- Credentials: admin@launchpad.app / Admin@12345  |  <student email> / Student@12345');
  lines.push('PRAGMA foreign_keys = OFF;');
  for (const table of ['activity_logs', 'bookmarks', 'feedback', 'milestones', 'join_requests', 'project_members', 'project_tags', 'tags', 'projects', 'categories', 'users']) {
    lines.push(`DELETE FROM ${table};`);
  }
  lines.push('PRAGMA foreign_keys = ON;');
  lines.push('');

  lines.push('-- Users');
  let studentIndex = 0;
  for (const u of users) {
    const hash = u.role === 'admin' ? adminHash : studentHashes[studentIndex++];
    lines.push(
      `INSERT INTO users (id, name, email, password_hash, role, status, bio, major, avatar_url, token_version, created_at, updated_at) VALUES (${[
        u.id, q(u.name), q(u.email), q(hash), q(u.role), q('active'), q(u.bio), q(u.major), 'NULL', 0, q(u.created), q(u.created),
      ].join(', ')});`,
    );
  }
  lines.push('');

  lines.push('-- Categories');
  for (const c of categories) {
    const slug = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    lines.push(`INSERT INTO categories (id, name, slug, description, color, created_at) VALUES (${[c.id, q(c.name), q(slug), q(c.description), q(c.color), q('2026-08-01T02:30:00.000Z')].join(', ')});`);
  }
  lines.push('');

  lines.push('-- Tags');
  tags.forEach((name, index) => {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    lines.push(`INSERT INTO tags (id, name, slug) VALUES (${index + 1}, ${q(name)}, ${q(slug)});`);
  });
  lines.push('');

  lines.push('-- Projects');
  for (const p of projects) {
    lines.push(
      `INSERT INTO projects (id, title, summary, description, category_id, owner_id, status, team_size, seeking_members, repo_url, demo_url, is_featured, created_at, updated_at) VALUES (${[
        p.id, q(p.title), q(p.summary), q(p.description), p.category, p.owner, q(p.status), p.teamSize, p.seeking, q(p.repo), q(p.demo), p.featured, q(p.created), q(p.updated),
      ].join(', ')});`,
    );
  }
  lines.push('');

  lines.push('-- Project tags');
  const tagIdByName = new Map(tags.map((t, i) => [t.toLowerCase(), i + 1]));
  for (const p of projects) {
    for (const t of p.tags) {
      const tagId = tagIdByName.get(t.toLowerCase());
      if (!tagId) throw new Error(`Unknown tag ${t}`);
      lines.push(`INSERT INTO project_tags (project_id, tag_id) VALUES (${p.id}, ${tagId});`);
    }
  }
  lines.push('');

  lines.push('-- Team members');
  for (const [pid, uid, role, joined] of members) {
    lines.push(`INSERT INTO project_members (project_id, user_id, role_title, joined_at) VALUES (${[pid, uid, q(role), q(joined)].join(', ')});`);
  }
  lines.push('');

  lines.push('-- Join requests');
  for (const r of requests) {
    const [pid, uid, role, message, status, rb, ra, created, updated] = r;
    lines.push(
      `INSERT INTO join_requests (project_id, applicant_id, role_wanted, message, status, reviewed_by, reviewed_at, created_at, updated_at) VALUES (${[
        pid, uid, q(role), q(message), q(status), rb ?? 'NULL', q(ra), q(created), q(updated),
      ].join(', ')});`,
    );
  }
  lines.push('');

  lines.push('-- Milestones');
  for (const [pid, title, description, due, status, createdBy, completedAt] of milestones) {
    lines.push(
      `INSERT INTO milestones (project_id, title, description, due_date, status, created_by, completed_at, created_at, updated_at) VALUES (${[
        pid, q(title), q(description), q(due), q(status), createdBy, q(completedAt), q('2026-09-01T08:00:00.000Z'), q(completedAt ?? '2026-12-15T08:00:00.000Z'),
      ].join(', ')});`,
    );
  }
  lines.push('');

  lines.push('-- Feedback');
  for (const [pid, author, body, rating, created] of feedback) {
    lines.push(
      `INSERT INTO feedback (project_id, author_id, body, rating, created_at, updated_at) VALUES (${[pid, author, q(body), rating, q(created), q(created)].join(', ')});`,
    );
  }
  lines.push('');

  lines.push('-- Bookmarks');
  for (const [uid, pid, created] of bookmarks) {
    lines.push(`INSERT INTO bookmarks (project_id, user_id, created_at) VALUES (${[pid, uid, q(created)].join(', ')});`);
  }
  lines.push('');

  lines.push('-- Activity log');
  for (const [uid, action, entityType, entityId, summary, created] of activities) {
    lines.push(
      `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, summary, created_at) VALUES (${[uid, q(action), q(entityType), entityId, q(summary), q(created)].join(', ')});`,
    );
  }
  lines.push('');
  lines.push("INSERT INTO activity_logs (user_id, action, entity_type, entity_id, summary, created_at) VALUES (NULL, 'system.seeded', 'system', NULL, 'Demo dataset loaded', '2026-08-01T02:00:00.000Z');");
  lines.push('');

  const outPath = resolve(process.cwd(), 'database', 'seed.sql');
  writeFileSync(outPath, lines.join('\n'), 'utf8');
  console.log(`Wrote ${outPath} (${lines.length} lines)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
