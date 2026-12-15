import 'reflect-metadata';
import { BadRequestException, Body, Controller, Module, Post, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { drawFigure, extractExam, makeVariant } from './ai';
import { toSvg } from './svg';
import { compile, toLatex } from './latex';

@Controller('api')
class ExamController {
  @Post('extract')
  @UseInterceptors(FilesInterceptor('files', 6, { limits: { fileSize: 8 * 1024 * 1024 } }))
  async extract(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files?.length) throw new BadRequestException('Chưa chọn ảnh hoặc PDF.');
    return { latex: toLatex(await extractExam(files)) };
  }

  @Post('figure')
  @UseInterceptors(FilesInterceptor('files', 1, { limits: { fileSize: 8 * 1024 * 1024 } }))
  async figure(@UploadedFiles() files: Express.Multer.File[] = [], @Body('description') description = '') {
    if (!description && !files.length) throw new BadRequestException('Hãy mô tả hình hoặc chọn ảnh hình.');
    return drawFigure(description, files);
  }

  @Post('variant')
  variant(@Body() body: { source?: string; mode?: string; answers?: boolean }) {
    if (!body.source?.trim()) throw new BadRequestException('Chưa có bài gốc.');
    return makeVariant(body.source, body.mode ?? 'similar', !!body.answers);
  }

  @Post('svg')
  async svg(@Body('tikz') tikz: string) {
    try {
      return { svg: await toSvg(tikz) };
    } catch (e) {
      console.error(e);
      const detail = String((e as Error)?.message ?? e).slice(-300);
      throw new BadRequestException(`Mã hình bị lỗi, hãy sửa hoặc vẽ lại. (${detail})`);
    }
  }

  @Post('compile')
  async pdf(@Body('latex') latex: string, @Res() res: Response) {
    if (!latex) throw new BadRequestException('Chưa có nội dung LaTeX.');
    const pdf = await compile(latex); // lỗi thì trả JSON, chưa đặt kiểu PDF
    res.type('application/pdf').send(pdf);
  }
}

@Module({ controllers: [ExamController] })
class AppModule {}

NestFactory.create(AppModule).then((app) => {
  // FRONTEND_URL có thể chứa nhiều địa chỉ, cách nhau bằng dấu phẩy
  const origins = (process.env.FRONTEND_URL || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
  app.enableCors({ origin: origins.length ? origins : true });
  return app.listen(Number(process.env.PORT) || 3000, '0.0.0.0');
});