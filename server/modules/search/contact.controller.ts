import { Controller, Get, Query } from '@nestjs/common';
import { ContactService } from './contact.service';

interface SearchResult {
  open_id: string;
  name: string;
}

@Controller('api/contact/users')
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Get('search')
  async search(@Query('q') query: string): Promise<SearchResult[]> {
    if (!query || query.length < 1) return [];
    const users = await this.contactService.searchUsers(query);
    return users.map(u => ({ open_id: u.open_id, name: u.name }));
  }
}
