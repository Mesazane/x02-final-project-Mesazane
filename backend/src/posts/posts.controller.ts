import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { PostsService } from './posts.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() createPostDto: CreatePostDto, @Request() req) {
    return this.postsService.create(createPostDto, req.user.username);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  findAll(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('search') search?: string,
    @Query('author') author?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Request() req?,
  ) {
    return this.postsService.findAll(
      parseInt(page),
      parseInt(limit),
      req?.user?.username,
      search,
      author,
      dateFrom,
      dateTo,
    );
  }

  @Get('user/:username')
  @UseGuards(OptionalJwtAuthGuard)
  findByUser(
    @Param('username') username: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Request() req?,
  ) {
    return this.postsService.findByUser(
      username,
      parseInt(page),
      parseInt(limit),
      req?.user?.username,
    );
  }

  @Get('user/:username/replies')
  @UseGuards(OptionalJwtAuthGuard)
  findUserReplies(
    @Param('username') username: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Request() req?,
  ) {
    return this.postsService.findUserReplies(
      username,
      parseInt(page),
      parseInt(limit),
      req?.user?.username,
    );
  }

  @Get('user/:username/media')
  @UseGuards(OptionalJwtAuthGuard)
  findUserMedia(
    @Param('username') username: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Request() req?,
  ) {
    return this.postsService.findUserMedia(
      username,
      parseInt(page),
      parseInt(limit),
      req?.user?.username,
    );
  }

  @Get('user/:username/reposts')
  @UseGuards(OptionalJwtAuthGuard)
  findUserReposts(
    @Param('username') username: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Request() req?,
  ) {
    return this.postsService.findUserReposts(
      username,
      parseInt(page),
      parseInt(limit),
      req?.user?.username,
    );
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(@Param('id') id: string, @Request() req?) {
    return this.postsService.findOne(id, req?.user?.username);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Body() updatePostDto: UpdatePostDto,
    @Request() req,
  ) {
    return this.postsService.update(id, updatePostDto, req.user.username);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@Param('id') id: string, @Request() req) {
    return this.postsService.remove(id, req.user.username);
  }

  // LIKES
  @Post(':id/like')
  @UseGuards(JwtAuthGuard)
  likePost(@Param('id') id: string, @Request() req) {
    return this.postsService.likePost(id, req.user.username);
  }

  @Delete(':id/like')
  @UseGuards(JwtAuthGuard)
  unlikePost(@Param('id') id: string, @Request() req) {
    return this.postsService.unlikePost(id, req.user.username);
  }

  @Get(':id/likes')
  getLikes(
    @Param('id') id: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.postsService.getLikes(id, parseInt(page), parseInt(limit));
  }

  // REPOSTS
  @Post(':id/repost')
  @UseGuards(JwtAuthGuard)
  repost(@Param('id') id: string, @Request() req) {
    return this.postsService.repostPost(id, req.user.username);
  }

  @Delete(':id/repost')
  @UseGuards(JwtAuthGuard)
  unrepost(@Param('id') id: string, @Request() req) {
    return this.postsService.unrepostPost(id, req.user.username);
  }

  @Get(':id/reposts')
  getReposts(
    @Param('id') id: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.postsService.getReposts(id, parseInt(page), parseInt(limit));
  }

  // COMMENTS
  @Post(':id/comments')
  @UseGuards(JwtAuthGuard)
  addComment(
    @Param('id') id: string,
    @Body() createCommentDto: CreateCommentDto,
    @Request() req,
  ) {
    return this.postsService.addComment(id, req.user.username, createCommentDto);
  }

  @Get(':id/comments')
  getComments(
    @Param('id') id: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.postsService.getComments(id, parseInt(page), parseInt(limit));
  }

  @Delete('comments/:commentId')
  @UseGuards(JwtAuthGuard)
  deleteComment(@Param('commentId') commentId: string, @Request() req) {
    return this.postsService.deleteComment(commentId, req.user.username);
  }
}
