import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { SalesDocument } from './document.entity';

/** One line of a document: description × quantity at a rate. */
@Entity({ name: 'document_lines' })
@Check('CHK_document_lines_values', `"quantity" > 0 AND "rate" >= 0 AND "amount" >= 0`)
@Index('UQ_document_lines_position', ['documentId', 'position'], { unique: true })
export class DocumentLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  documentId: string;

  @ManyToOne(() => SalesDocument, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'documentId' })
  document: Relation<SalesDocument>;

  @Column({ type: 'integer' })
  position: number;

  @Column({ type: 'varchar', length: 500 })
  description: string;

  @Column({ type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  rate: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;
}
