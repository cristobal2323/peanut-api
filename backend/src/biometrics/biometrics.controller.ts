import { Body, Controller, Delete, Get, Headers, Param, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { BiometricsService } from './biometrics.service';
import { EnrollNosePrintDto } from './dto/enroll-nose-print.dto';

type AuthedRequest = Request & { user: { sub: string } };

@Controller('dogs/:dogId/nose-prints')
export class BiometricsController {
  constructor(private readonly biometrics: BiometricsService) {}

  @Post()
  enroll(
    @Param('dogId') dogId: string,
    @Body() body: EnrollNosePrintDto,
    @Req() req: AuthedRequest,
    @Headers('accept-language') lang?: string,
  ) {
    return this.biometrics.enrollNosePrint(dogId, req.user.sub, body.imageUrl, lang);
  }

  @Get()
  list(
    @Param('dogId') dogId: string,
    @Req() req: AuthedRequest,
    @Headers('accept-language') lang?: string,
  ) {
    return this.biometrics.listNosePrints(dogId, req.user.sub, lang);
  }

  @Delete(':printId')
  remove(
    @Param('dogId') dogId: string,
    @Param('printId') printId: string,
    @Req() req: AuthedRequest,
    @Headers('accept-language') lang?: string,
  ) {
    return this.biometrics.removeNosePrint(dogId, printId, req.user.sub, lang);
  }
}
