import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { FILE_PURPOSES, type FilePurpose } from '@/lib/files';

/** An uploaded file. Bytes live in storage under `storageKey`; this row is the catalogue entry. */
@Entity({ name: 'stored_files' })
export class StoredFile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  /** Random, server-generated. Never derived from the client's file name. */
  @Column({ type: 'varchar', length: 120, unique: true })
  storageKey: string;

  /** For display only (sanitised). */
  @Column({ type: 'varchar', length: 200 })
  originalName: string;

  @Column({ type: 'varchar', length: 60 })
  mimeType: string;

  @Column({ type: 'integer' })
  sizeBytes: number;

  @Column({ type: 'enum', enum: FILE_PURPOSES, enumName: 'file_purpose' })
  purpose: FilePurpose;
}
