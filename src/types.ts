export type Section = 'General English' | 'Analytical & Logical Reasoning' | 'Quantitative, DI & DS' | 'Ethics, Morality & Values'
export type Question = { id: string; section: Section; prompt: string; options: string[] }
export type ExamQuestion = Question
export type Result = { score: number; correct: number; incorrect: number; unanswered: number; total: number; percentage: number; section_scores: Record<string, number> }
