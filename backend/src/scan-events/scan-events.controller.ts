import { Body, Controller, Get, Headers, Param, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { ScanEventsService } from './scan-events.service';
import { CreateScanEventDto } from './dto/create-scan-event.dto';

type AuthedRequest = Request & { user?: { sub: string } };

@Controller('scan-events')
export class ScanEventsController {
  constructor(private readonly scanEventsService: ScanEventsService) {}

  @Post()
  create(
    @Body() body: CreateScanEventDto,
    @Req() req: AuthedRequest,
    @Headers('accept-language') lang?: string,
  ) {
    return this.scanEventsService.create(body, req.user?.sub, lang);
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.scanEventsService.getById(id);
  }
}
