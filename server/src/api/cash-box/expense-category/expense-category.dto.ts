import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateExpenseCategoryDto {
  @ApiProperty({ type: String, example: 'Kuryerlar uchun kiyim' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Kategoriya nomi majburiy' })
  @MaxLength(100, { message: 'Nom 100 belgidan oshmasin' })
  name: string;

  @ApiPropertyOptional({ type: String, example: 'Forma, kepka, futbolka' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500, { message: 'Tavsif 500 belgidan oshmasin' })
  description?: string;
}

export class UpdateExpenseCategoryDto {
  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: "Kategoriya nomi bo'sh bo'lmasin" })
  @MaxLength(100, { message: 'Nom 100 belgidan oshmasin' })
  name?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500, { message: 'Tavsif 500 belgidan oshmasin' })
  description?: string;
}
