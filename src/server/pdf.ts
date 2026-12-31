import PDFDocument from 'pdfkit';
import { formatInr } from '../lib/format.ts';

export interface AgreementPdfInput {
  documentNumber: string;
  packageTier: string;
  templateName: string;
  templateBody: string;
  landlordName: string;
  landlordAddress: string;
  tenantName: string;
  tenantAddress: string;
  propertyAddress: string;
  city: string;
  monthlyRentInr: string | number;
  securityDepositInr: string | number;
  leaseMonths: number;
  startDate: string;
  specialTerms?: string | null;
  createdAt: Date;
}

export function generateRentalAgreementPdf(input: AgreementPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 54,
      info: {
        Title: `Rental Agreement ${input.documentNumber}`,
        Author: 'FreeProperty.in',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const renderedBody = input.templateBody
      .replaceAll('{{LANDLORD_NAME}}', input.landlordName)
      .replaceAll('{{LANDLORD_ADDRESS}}', input.landlordAddress)
      .replaceAll('{{TENANT_NAME}}', input.tenantName)
      .replaceAll('{{TENANT_ADDRESS}}', input.tenantAddress)
      .replaceAll('{{PROPERTY_ADDRESS}}', input.propertyAddress)
      .replaceAll('{{CITY}}', input.city)
      .replaceAll('{{MONTHLY_RENT}}', formatInr(input.monthlyRentInr))
      .replaceAll('{{SECURITY_DEPOSIT}}', formatInr(input.securityDepositInr))
      .replaceAll('{{LEASE_MONTHS}}', String(input.leaseMonths))
      .replaceAll('{{START_DATE}}', input.startDate);

    // Header band
    doc.rect(0, 0, doc.page.width, 84).fill('#1A1A1D');
    doc.fillColor('#F7B731').fontSize(20).font('Helvetica-Bold').text('FreeProperty.in', 54, 26);
    doc
      .fillColor('#FAF8F4')
      .fontSize(9)
      .font('Helvetica')
      .text('DIGITAL RESIDENTIAL RENTAL AGREEMENT DRAFT', 54, 52);
    doc
      .fillColor('#FAF8F4')
      .fontSize(9)
      .text(`Ref: ${input.documentNumber}`, 380, 32, { align: 'right', width: 160 })
      .text(`Package: ${input.packageTier.toUpperCase()}`, 380, 48, { align: 'right', width: 160 });

    doc.moveDown(3);
    doc.fillColor('#1A1A1D');

    doc.font('Helvetica-Bold').fontSize(15).text(input.templateName, 54, 108);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#5A5A60')
      .text(
        `Generated on ${input.createdAt.toISOString().slice(0, 10)} · City: ${input.city} · Duration: ${input.leaseMonths} months`,
        54,
        130,
      );

    // Summary box
    doc
      .roundedRect(54, 154, doc.page.width - 108, 92, 4)
      .fillAndStroke('#FAF8F4', '#E5E0D5');

    doc.fillColor('#1A1A1D').font('Helvetica-Bold').fontSize(9.5);
    doc.text('LICENSOR / LANDLORD', 68, 168);
    doc.text('LICENSEE / TENANT', 310, 168);

    doc.font('Helvetica').fontSize(9.5).fillColor('#2D2D32');
    doc.text(`${input.landlordName}\n${input.landlordAddress}`, 68, 184, { width: 220 });
    doc.text(`${input.tenantName}\n${input.tenantAddress}`, 310, 184, { width: 220 });

    // Financial strip
    doc.moveDown(2);
    const finY = 262;
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#1A1A1D');
    doc.text(`Monthly Rent: ${formatInr(input.monthlyRentInr)}`, 54, finY);
    doc.text(`Security Deposit: ${formatInr(input.securityDepositInr)}`, 220, finY);
    doc.text(`Commencement: ${input.startDate}`, 400, finY);

    doc
      .moveTo(54, finY + 20)
      .lineTo(doc.page.width - 54, finY + 20)
      .strokeColor('#E5E0D5')
      .lineWidth(1)
      .stroke();

    // Legal body
    doc.font('Helvetica').fontSize(10.2).fillColor('#1A1A1D');
    doc.text(renderedBody, 54, finY + 34, {
      width: doc.page.width - 108,
      lineGap: 4,
      align: 'left',
    });

    if (input.specialTerms?.trim()) {
      doc.moveDown(1.2);
      doc.font('Helvetica-Bold').fontSize(10.5).text('Additional Mutually Agreed Terms');
      doc.moveDown(0.3);
      doc.font('Helvetica').fontSize(10).text(input.specialTerms.trim(), { lineGap: 3 });
    }

    // Signature block
    doc.moveDown(2.5);
    const sigY = Math.min(doc.y, doc.page.height - 130);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#1A1A1D');
    doc.text('__________________________', 54, sigY);
    doc.text('__________________________', 340, sigY);
    doc.font('Helvetica').fontSize(9).fillColor('#5A5A60');
    doc.text(`Landlord: ${input.landlordName}`, 54, sigY + 18);
    doc.text(`Tenant: ${input.tenantName}`, 340, sigY + 18);

    // Footer disclaimer
    doc
      .fontSize(8)
      .fillColor('#5A5A60')
      .text(
        'Prepared via FreeProperty.in (www.freeproperty.in · support@freeproperty.in) using an administrator-approved template. Stamp duty, e-signing, and sub-registrar registration must be completed as applicable under state law.',
        54,
        doc.page.height - 54,
        { width: doc.page.width - 108, align: 'center' },
      );

    doc.end();
  });
}
