const tex2svg = require('node-tikzjax').default;
let queue: Promise<unknown> = Promise.resolve(); // thư viện chỉ vẽ được từng hình một

export function toSvg(tikz: string): Promise<string> {
  const job = queue.then(() => tex2svg(`\\begin{document}${tikz}\\end{document}`,
    { tikzLibraries: 'angles,quotes,patterns,calc,arrows.meta', texPackages: { amsmath: '' }, embedFontCss: true }));
  queue = job.catch(() => {});
  return job.then((s: string) => s.replace(/<script[\s\S]*?<\/script>|\son\w+="[^"]*"/gi, ''));
}