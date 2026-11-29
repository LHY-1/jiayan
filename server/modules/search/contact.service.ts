import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

interface LarkUser {
  open_id: string;
  name: string;
}

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);
  private readonly baseUrl = 'https://open.feishu.cn';

  constructor(private readonly httpService: HttpService) {}

  async searchUsers(query: string): Promise<LarkUser[]> {
    try {
      const resp = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/open-apis/contact/v3/users/search`, {
          params: { query, page_size: 20 },
        })
      );
      return resp.data?.data?.items ?? [];
    } catch (err) {
      this.logger.error(`搜索用户失败: ${JSON.stringify(err)}`);
      return [];
    }
  }
}
