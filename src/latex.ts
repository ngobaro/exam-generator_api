import { BadRequestException } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Thoát ký tự đặc biệt, giữ nguyên phần công thức $...$
const esc = (s: unknown) =>
  String(s ?? '')
    .split(/(\$\$[\s\S]*?\$\$|\$[^$]*\$)/)
    .map((p, i) => (i % 2 ? p : p.replace(/(?<!\\)([%&#_])/g, '\\$1').replace(/\n+/g, '\n\n')))
    .join('');

const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function toLatex({ header: h = {} as any, bai = [] as any[] }) {
  const body = bai.map((b, i) => {
    const qs = (b.cau_hoi ?? []).map((c: any) => `  \\item ${esc(c.noi_dung)}` + (c.tikz ? `\n\n\\begin{center}\n${c.tikz}\n\\end{center}` : '')).join('\n');
    return [
      `\\noindent\\textbf{Bài ${roman[i] ?? i + 1}} \\textit{(${esc(b.diem)} điểm)}\\par`,
      esc(b.noi_dung),
      b.tikz ? `\\begin{center}\n${b.tikz}\n\\end{center}` : b.hinh ? `\\begin{center}\\fbox{\\parbox[c][3cm][c]{6cm}{\\centering Chèn ${esc(b.hinh)}}}\\end{center}` : '',
      qs ? `\\begin{enumerate}\n${qs}\n\\end{enumerate}` : '',
    ].filter(Boolean).join('\n\n');
  }).join('\n\n');

  return String.raw`\documentclass[12pt,a4paper]{article}
\usepackage{fontspec,amsmath,amssymb,array,arydshln,enumitem,graphicx,tikz}
\usetikzlibrary{angles,quotes,patterns,calc,arrows.meta}
\usepackage[margin=1.8cm]{geometry}
\IfFontExistsTF{Times New Roman}{\setmainfont{Times New Roman}}{\setmainfont{TeX Gyre Termes}}
\setlist{nosep}
\begin{document}
\noindent\begin{tabular}{:>{\centering\arraybackslash}p{0.39\linewidth}:>{\centering\arraybackslash}p{0.53\linewidth}:}
\hdashline
` + `${esc(h.ubnd)}\\newline\\textbf{${esc(h.truong)}} &
\\textbf{${esc(h.ky_thi)}}\\newline Năm học: ${esc(h.nam_hoc)}\\newline Môn: ${esc(h.mon)} -- Khối ${esc(h.khoi)}\\newline Ngày kiểm tra: \\dotfill\\newline \\textit{Thời gian: ${esc(h.thoi_gian)} phút (không kể thời gian phát đề)}\\\\
\\hdashline
\\end{tabular}

\\medskip\\noindent{\\large\\textbf{ĐỀ ${esc(String(h.ma_de ?? '').replace(/^đề\s*/i, ''))}}}

\\noindent\\textbf{\\textit{Họ và tên:}} \\dotfill\\ \\textbf{\\textit{Lớp:}} \\makebox[3.5cm]{\\dotfill}

${body}

\\begin{center}\\textbf{--- HẾT ---}\\end{center}
\\end{document}
`;
}

export async function compile(latex: string): Promise<Buffer> {
  const local = resolve('bin', process.platform === 'win32' ? 'tectonic.exe' : 'tectonic');
  const bin = process.env.TECTONIC_PATH || (existsSync(local) ? local : 'tectonic');
  const dir = await mkdtemp(join(tmpdir(), 'dethi-'));
  try {
    await writeFile(join(dir, 'main.tex'), latex);
    await new Promise<void>((ok, fail) =>
      execFile(bin, ['--untrusted', 'main.tex'], { cwd: dir, timeout: 240_000 }, (e, _o, stderr) =>
        {
        if (!e) return ok();
        const msg = stderr.slice(-1500) || `Không chạy được ${bin}: ${e.message}`;
        console.error(msg);
        fail(new BadRequestException(msg));
      }));
    return await readFile(join(dir, 'main.pdf'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
