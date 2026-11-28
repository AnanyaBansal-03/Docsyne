// backend/templates/index.js
// All starter templates live here (one place), so adding a new one is just
// adding an entry to TEMPLATES. The Templates page lists them and
// "create from template" copies one into a new document.
//
// - Documents and reports are HTML (what the Tiptap editor stores)
// - Presentations are slide objects: { id, layout, title, body, body2, bg, color }
//     layout: "title" | "content" | "two-column" | "section"
//     body / body2: plain text, one bullet per line ("• " at the start of a line)

// ---------- tiny HTML helpers ----------
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const align = (a) => (a ? ` style="text-align: ${a}"` : "");
const h1 = (t, a) => `<h1${align(a)}>${esc(t)}</h1>`;
const h2 = (t, a) => `<h2${align(a)}>${esc(t)}</h2>`;
const h3 = (t, a) => `<h3${align(a)}>${esc(t)}</h3>`;
const p = (t, a) => `<p${align(a)}>${t === "" ? "" : t}</p>`; // t may contain <strong>/<em>
const b = (t) => `<strong>${esc(t)}</strong>`;
const ul = (items) => `<ul>${items.map((i) => `<li><p>${i}</p></li>`).join("")}</ul>`;
const ol = (items) => `<ol>${items.map((i) => `<li><p>${i}</p></li>`).join("")}</ol>`;
const task = (items) =>
  `<ul data-type="taskList">${items
    .map((i) => `<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>${i}</p></div></li>`)
    .join("")}</ul>`;
const hr = () => "<hr>";
const table = (headers, rows) =>
  `<table><tbody><tr>${headers.map((h) => `<th><p>${esc(h)}</p></th>`).join("")}</tr>${rows
    .map((r) => `<tr>${r.map((c) => `<td><p>${c === "" ? "" : esc(c)}</p></td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
const gap = () => "<p></p>";

const today = () =>
  new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

// ---------- slide helpers ----------
const S = (n, layout, title, body = "", body2 = "", theme = THEMES.white) => ({
  id: String(n), layout, title, body, body2, bg: theme.bg, color: theme.color,
});
const THEMES = {
  white: { bg: "#ffffff", color: "#111827" },
  gray: { bg: "#f3f4f6", color: "#111827" },
  warm: { bg: "#fef3c7", color: "#451a03" },
  mint: { bg: "#dcfce7", color: "#052e16" },
  sky: { bg: "#dbeafe", color: "#172554" },
  rose: { bg: "#fce7f3", color: "#500724" },
  dark: { bg: "#1e1e1e", color: "#ffffff" },
  violet: { bg: "linear-gradient(135deg, #4c1d95 0%, #7c3aed 55%, #c026d3 100%)", color: "#ffffff" },
  ocean: { bg: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)", color: "#ffffff" },
};

// ---------- the templates ----------
const TEMPLATES = [
  // ===================== DOCUMENTS =====================
  // (a blank document / report / deck is created without a template)
  {
    id: "meeting-notes",
    title: "Meeting Notes",
    desc: "Agenda, attendees, decisions and action items.",
    category: "document",
    build: () => ({
      content: [
        h1("Meeting Notes"),
        table(["Date", "Time", "Location / Link", "Note taker"], [[today(), "", "", ""]]),
        gap(),
        h2("Attendees"),
        ul(["[Name] – [Role]", "[Name] – [Role]"]),
        h2("Agenda"),
        ol(["Updates since last meeting", "Main discussion topic", "Open questions"]),
        h2("Discussion"),
        p("Write the key points that were discussed..."),
        h2("Decisions"),
        ul(["Decision 1", "Decision 2"]),
        h2("Action items"),
        task(["[Task] – [Owner] – [Due date]", "[Task] – [Owner] – [Due date]", "[Task] – [Owner] – [Due date]"]),
        hr(),
        p("<em>Next meeting: [date and time]</em>"),
      ].join(""),
    }),
  },
  {
    id: "project-plan",
    title: "Project Plan",
    desc: "Goals, milestones, tasks and risks in one page.",
    category: "document",
    popular: true,
    build: () => ({
      content: [
        h1("[Project Name] – Project Plan"),
        p(`${b("Owner:")} [Name] &nbsp;|&nbsp; ${b("Start:")} [date] &nbsp;|&nbsp; ${b("Target finish:")} [date]`),
        hr(),
        h2("1. Overview"),
        p("In two or three sentences: what are we building and why does it matter?"),
        h2("2. Goals"),
        ul(["Goal 1 – what success looks like", "Goal 2", "Goal 3"]),
        h2("3. Milestones"),
        table(["Milestone", "Owner", "Due date", "Status"], [
          ["Kick-off", "", "", "Not started"],
          ["First working version", "", "", "Not started"],
          ["Testing and fixes", "", "", "Not started"],
          ["Launch", "", "", "Not started"],
        ]),
        gap(),
        h2("4. Task checklist"),
        task(["Set up the repository and tools", "Design the main screens", "Build the core features", "Test with real users"]),
        h2("5. Risks"),
        table(["Risk", "Impact", "How we handle it"], [
          ["", "High / Medium / Low", ""],
          ["", "High / Medium / Low", ""],
        ]),
        gap(),
        h2("6. Notes"),
        p("Anything else the team should know..."),
      ].join(""),
    }),
  },

  // ===================== REPORTS =====================
  {
    id: "college-report",
    title: "College Project Report",
    desc: "Cover page, certificate, abstract, chapters, references.",
    category: "report",
    popular: true,
    build: () => ({
      content: [
        // Cover page
        gap(), gap(),
        h2("A PROJECT REPORT ON", "center"),
        h1("[Project Title]", "center"),
        gap(),
        p("Submitted in partial fulfillment of the requirements for the degree of", "center"),
        p(b("Bachelor of Engineering – Computer Science"), "center"),
        gap(),
        p(b("Submitted by"), "center"),
        p("[Your Name] &nbsp;(Roll No. [Roll No.])", "center"),
        gap(),
        p(b("Under the guidance of"), "center"),
        p("[Guide Name], [Designation]", "center"),
        gap(),
        p(b("[University Name], [City]"), "center"),
        p("[Month, Year]", "center"),
        hr(),
        // Certificate
        h2("Certificate", "center"),
        p("This is to certify that the project report entitled <strong>“[Project Title]”</strong> is a bonafide work carried out by <strong>[Your Name]</strong> in partial fulfillment of the requirements for the award of the degree of Bachelor of Engineering at [University Name], during the academic year [20XX–20XX]."),
        gap(),
        table(["Project Guide", "Head of Department"], [["[Name]", "[Name]"], ["Signature: ____________", "Signature: ____________"]]),
        hr(),
        // Declaration
        h2("Declaration", "center"),
        p("I hereby declare that this report is my own work and that, to the best of my knowledge, it contains no material previously published by another person except where due acknowledgement has been made."),
        p("[Your Name] &nbsp;|&nbsp; [Date]", "right"),
        hr(),
        // Acknowledgement
        h2("Acknowledgement", "center"),
        p("I would like to express my sincere gratitude to my guide, [Guide Name], for the support and direction given throughout this project. I also thank my friends and family for their constant encouragement."),
        hr(),
        // Abstract
        h2("Abstract", "center"),
        p("Write a 150–250 word summary: the problem, your approach, the main result and the conclusion."),
        p("<em>Keywords: keyword 1, keyword 2, keyword 3</em>"),
        hr(),
        // Contents
        h2("Table of Contents"),
        ol(["Introduction", "Literature Review", "System Design", "Implementation", "Results and Discussion", "Conclusion and Future Scope", "References"]),
        hr(),
        // Chapters
        h1("1. Introduction"),
        h2("1.1 Background"),
        p("Introduce the area and why it matters."),
        h2("1.2 Problem Statement"),
        p("State the problem in one clear paragraph."),
        h2("1.3 Objectives"),
        ul(["Objective 1", "Objective 2", "Objective 3"]),
        h2("1.4 Scope"),
        p("What the project covers, and what it does not."),
        h1("2. Literature Review"),
        p("Summarise related work and show the gap your project fills."),
        table(["Paper / Tool", "Year", "What it does", "Limitation"], [["", "", "", ""], ["", "", "", ""]]),
        gap(),
        h1("3. System Design"),
        h2("3.1 Architecture"),
        p("Describe the overall design. Add a diagram here."),
        h2("3.2 Technology Stack"),
        table(["Layer", "Technology", "Why"], [["Frontend", "", ""], ["Backend", "", ""], ["Database", "", ""]]),
        gap(),
        h1("4. Implementation"),
        p("Explain the main modules and how they work together."),
        h1("5. Results and Discussion"),
        p("Show screenshots, test results and what they mean."),
        h1("6. Conclusion and Future Scope"),
        p("Summarise what you achieved and what could be added next."),
        hr(),
        h1("References"),
        ol(["Author, “Title,” <em>Publisher / Journal</em>, Year.", "Author, “Title,” <em>Publisher / Journal</em>, Year."]),
      ].join(""),
    }),
  },
  {
    id: "lab-report",
    title: "Lab Report",
    desc: "Aim, apparatus, procedure, observations, result.",
    category: "report",
    build: () => ({
      content: [
        h1("[Experiment Title]", "center"),
        table(["Name", "Roll No.", "Subject", "Date"], [["", "", "", today()]]),
        gap(),
        h2("Aim"),
        p("State what this experiment sets out to do."),
        h2("Apparatus / Software"),
        ul(["Item 1", "Item 2"]),
        h2("Theory"),
        p("Brief background and the formulas used."),
        h2("Procedure"),
        ol(["Step 1", "Step 2", "Step 3"]),
        h2("Observations"),
        table(["S.No.", "Reading 1", "Reading 2", "Reading 3", "Average"], [
          ["1", "", "", "", ""],
          ["2", "", "", "", ""],
          ["3", "", "", "", ""],
        ]),
        gap(),
        h2("Calculations"),
        p("Show one worked example."),
        h2("Result"),
        p("The final value or outcome."),
        h2("Conclusion"),
        p("What the result tells you, and any sources of error."),
        h2("Viva Questions"),
        ol(["Question 1", "Question 2"]),
      ].join(""),
    }),
  },

  // ===================== PRESENTATIONS =====================
  {
    id: "pitch-deck",
    title: "Startup Pitch Deck",
    desc: "10 slides: problem, solution, market, team, ask.",
    category: "presentation",
    popular: true,
    build: () => ({
      slides: [
        S(1, "title", "[Company Name]", "One line: what you do and for whom", "", THEMES.violet),
        S(2, "content", "The Problem", "• Who has the problem?\n• How painful is it today?\n• What do people do about it now?", "", THEMES.white),
        S(3, "content", "Our Solution", "• What you built\n• Why it is better\n• The one thing users love", "", THEMES.gray),
        S(4, "two-column", "How It Works", "• Step 1\n• Step 2\n• Step 3", "• Key feature A\n• Key feature B\n• Key feature C", THEMES.white),
        S(5, "content", "Market Opportunity", "• Total market: $__\n• Reachable market: $__\n• First target group", "", THEMES.sky),
        S(6, "content", "Business Model", "• How you make money\n• Pricing\n• Cost to serve a customer", "", THEMES.mint),
        S(7, "content", "Traction", "• Users / customers so far\n• Growth rate\n• Early wins and quotes", "", THEMES.white),
        S(8, "two-column", "Competition", "• Competitor 1\n• Competitor 2\n• Competitor 3", "• Why we win\n• What is hard to copy", THEMES.gray),
        S(9, "content", "The Team", "• [Name] – [Role], [one proud fact]\n• [Name] – [Role]\n• [Name] – [Role]", "", THEMES.warm),
        S(10, "title", "The Ask", "We are raising $__ to reach __ in __ months", "", THEMES.dark),
      ],
    }),
  },
  {
    id: "project-presentation",
    title: "College Project Presentation",
    desc: "Viva-ready deck: problem, design, demo, results.",
    category: "presentation",
    popular: true,
    build: () => ({
      slides: [
        S(1, "title", "[Project Title]", "[Your Name] • [Roll No.] • Guide: [Guide Name]\n[University Name] • [Month, Year]", "", THEMES.ocean),
        S(2, "content", "Agenda", "• Problem and motivation\n• Objectives\n• Design and technology\n• Demo and results\n• Conclusion and future scope", "", THEMES.white),
        S(3, "content", "Problem Statement", "• What problem exists today?\n• Who is affected?\n• Why existing solutions fall short", "", THEMES.gray),
        S(4, "content", "Objectives", "• Objective 1\n• Objective 2\n• Objective 3", "", THEMES.white),
        S(5, "section", "System Design", "How the pieces fit together", "", THEMES.dark),
        S(6, "two-column", "Architecture and Tech Stack", "• Frontend: \n• Backend: \n• Database: \n• Real-time: ", "• Add an architecture diagram on the slide, or describe the data flow in 3 steps", THEMES.white),
        S(7, "content", "Key Features", "• Feature 1\n• Feature 2\n• Feature 3\n• Feature 4", "", THEMES.sky),
        S(8, "section", "Live Demo", "Show the 3 most important screens", "", THEMES.violet),
        S(9, "two-column", "Results", "• Test results\n• Performance numbers", "• What worked well\n• Limitations", THEMES.mint),
        S(10, "content", "Conclusion and Future Scope", "• What we achieved\n• What we would add next\n• What we learned", "", THEMES.white),
        S(11, "title", "Thank You", "Questions?", "", THEMES.dark),
      ],
    }),
  },
];

const CATEGORY_TYPE = { document: "document", report: "report", presentation: "presentation" };

const findTemplate = (id) => TEMPLATES.find((t) => t.id === id);

// What the Templates page needs: name, description and a preview of the first page / slides
const listTemplates = () =>
  TEMPLATES.map((t) => {
    const built = t.build();
    return {
      id: t.id,
      title: t.title,
      desc: t.desc,
      category: t.category,
      type: CATEGORY_TYPE[t.category],
      popular: !!t.popular,
      slideCount: built.slides ? built.slides.length : 0,
      // the full content, so the preview window can show the whole template
      previewHtml: built.content || "",
      previewSlides: built.slides || [],
    };
  });

module.exports = { TEMPLATES, findTemplate, listTemplates, CATEGORY_TYPE };
