import { IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateSelfDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phone_number?: string;

  // ⚠️ Kamida 6 belgi (audit security-10) — avval '1' ham qabul qilinardi.
  @IsOptional()
  @IsString()
  @MinLength(6, { message: "Parol kamida 6 belgidan iborat bo'lishi kerak" })
  password?: string;

  /**
   * Joriy parol — yangi parol qo'yishda yoki telefon raqamini almashtirishda
   * MAJBURIY (audit security-10). Avval bitta o'g'irlangan token bilan parol
   * va kirish telefonini almashtirib, egasini butunlay chiqarib yuborish
   * mumkin edi.
   */
  @IsOptional()
  @IsString()
  current_password?: string;

  @IsOptional()
  @IsString()
  avatar_id?: string;
}
