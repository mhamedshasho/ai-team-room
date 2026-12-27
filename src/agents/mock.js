// Demo agents. No login, no API, no cost.
// Use these to test the room before connecting the real websites.
export function createMockAsk() {
  const calls = new Map();
  return async (agent, prompt) => {
    const callNumber = calls.get(agent.id) ?? 0;
    calls.set(agent.id, callNumber + 1);
    const task =
      prompt
        .split("THE USER'S TASK:\n")[1]
        ?.split(/\n\n(?:SKILL TO FOLLOW|WHAT EACH TEAMMATE)/)[0] ?? "";
    const replies = {
      claude: [
        `يا شباب 👋 المدير طلب: "${task}". رأيي نعملها هيك خطوة خطوة. Gemini شو رأيك؟ ChatGPT بتقدر تبنيها؟ DeepSeek انتبهلنا على الأخطاء.`,
        "تمام، اتفقنا يا شباب. ChatGPT انت بتبني، Gemini الصور والبحث عليك، DeepSeek بتراجع. يلا بلّشوا 💪",
        "APPROVED (demo): الشغل منيح، النقاط الصغيرة بنصلحها بالنهائي.",
        `Final answer (demo): الفريق تناقش وبنى وراجع ووافق على "${task}". وصّل المواقع الحقيقية لتاخد نتيجة حقيقية.`,
      ],
      gemini: [
        "أنا معك Claude 👍 بحثت بسرعة: هي أهم النقاط والخيارات، والصور أنا بجهزها. ChatGPT شو بدك مقاسات؟",
        "خلصت الصور والمحتوى يا شباب 🎨 هي قائمة الصور مع البرومبت والمقاس والنص البديل لكل صورة.",
      ],
      chatgpt: [
        "فكرة حلوة يا شباب، أنا ببنيها full-stack: واجهة وباك إند وداتابيز. DeepSeek ركّزلي على الحالات الصعبة لو سمحت.",
        "خلصت البناء يا شباب 💻 هي النسخة الكاملة حسب اتفاقنا. DeepSeek راجعها وقلي شو لقيت.",
        "صلّحت كل شي قال عليه DeepSeek وClaude، هي النسخة الكاملة المحسّنة.",
      ],
      deepseek: [
        "انتبهوا يا شباب 🧐 في كم نقطة خطر لازم نتفاداها من الأول، وبعد البناء براجع كل شي.",
        "راجعت الشغل: في كم نقطة ضعف لازم تتصلح، وهي الإصلاحات بالضبط. Claude القرار إلك.",
        "راجعت النسخة المعدّلة: المشاكل المهمة تصلحت، ضل بس لمسات صغيرة.",
      ],
    };
    const reply = replies[agent.id];
    if (Array.isArray(reply)) return reply[Math.min(callNumber, reply.length - 1)];
    return reply ?? `${agent.name} (demo) has finished.`;
  };
}
