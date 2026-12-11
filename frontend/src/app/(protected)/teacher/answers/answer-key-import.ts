export function parseAnswerKey(text: string) {
  const normalizedText = text.replace(/\u00a0/g, " ").replace(/\r/g, "\n");
  const pattern = /(\d{1,3})\s*[.):\-]\s*([A-D])(?=$|\s|[,;|]|\d{1,3}\s*[.):\-])/gi;
  const answers = new Map<number, number>();
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(normalizedText)) !== null) {
    const questionNumber = Number(match[1]);
    const answerIndex = match[2].toUpperCase().charCodeAt(0) - 65;
    if (questionNumber < 1) {
      throw new Error("Question numbers must start at 1.");
    }
    if (answers.has(questionNumber)) {
      throw new Error(`Question ${questionNumber} appears more than once in the answer key.`);
    }
    answers.set(questionNumber, answerIndex);
  }

  if (!answers.size) {
    throw new Error("No answers found. Use numbered entries such as 1. A, 2. B, 3. C.");
  }
  return answers;
}
