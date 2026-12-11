import { IsUrl } from 'class-validator';

export class EnrollNosePrintDto {
  @IsUrl({ require_tld: false, protocols: ['http', 'https'], require_protocol: true })
  imageUrl: string;
}
