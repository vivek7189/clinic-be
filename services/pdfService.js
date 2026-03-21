const PDFDocument = require('pdfkit');

class PDFService {
  generatePrescriptionPDF({ prescription, patient, doctor, clinic }) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 40, bottom: 40, left: 50, right: 50 }
        });

        const buffers = [];
        doc.on('data', chunk => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', reject);

        const pageWidth = doc.page.width - 100; // minus margins

        // ── Clinic Header ──
        doc.fontSize(18).font('Helvetica-Bold')
          .text(clinic?.name || 'Clinic', { align: 'center' });

        if (clinic?.address) {
          doc.fontSize(9).font('Helvetica')
            .text(typeof clinic.address === 'object'
              ? [clinic.address.street, clinic.address.city, clinic.address.state, clinic.address.pincode].filter(Boolean).join(', ')
              : clinic.address,
              { align: 'center' });
        }
        if (clinic?.phone) {
          doc.fontSize(9).text(`Phone: ${clinic.phone}`, { align: 'center' });
        }

        // Divider
        doc.moveDown(0.5);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(1).stroke('#333');
        doc.moveDown(0.5);

        // ── Doctor Info ──
        if (doctor) {
          doc.fontSize(12).font('Helvetica-Bold')
            .text(`Dr. ${doctor.name || ''}`, { continued: !!doctor.qualification });
          if (doctor.qualification) {
            doc.font('Helvetica').fontSize(10)
              .text(`  ${doctor.qualification}`);
          }
          if (doctor.registrationNo) {
            doc.fontSize(9).font('Helvetica')
              .text(`Reg. No: ${doctor.registrationNo}`);
          }
          doc.moveDown(0.3);
        }

        // ── Patient Info ──
        const patientY = doc.y;
        doc.fontSize(10).font('Helvetica-Bold').text('Patient: ', { continued: true });
        doc.font('Helvetica').text(patient?.name || prescription.patientName || 'N/A');

        const infoItems = [];
        if (patient?.gender) infoItems.push(patient.gender);
        if (patient?.dob) {
          const age = this.calculateAge(patient.dob);
          if (age) infoItems.push(`${age} yrs`);
        }
        if (patient?.phone) infoItems.push(`Ph: ${patient.phone}`);
        if (infoItems.length > 0) {
          doc.fontSize(9).text(infoItems.join(' | '));
        }

        // Date on right
        doc.fontSize(10).font('Helvetica')
          .text(`Date: ${prescription.date || new Date().toISOString().split('T')[0]}`,
            350, patientY, { width: 195, align: 'right' });

        doc.moveDown(0.5);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(0.5).stroke('#999');
        doc.moveDown(0.5);

        // ── Diagnosis ──
        if (prescription.diagnosis && prescription.diagnosis.length > 0) {
          doc.fontSize(10).font('Helvetica-Bold').text('Diagnosis: ', { continued: true });
          doc.font('Helvetica').text(
            Array.isArray(prescription.diagnosis) ? prescription.diagnosis.join(', ') : prescription.diagnosis
          );
          doc.moveDown(0.3);
        }

        // ── Rx Symbol ──
        doc.fontSize(24).font('Helvetica-Bold').text('℞', 50, doc.y);
        doc.moveDown(0.3);

        // ── Medicines Table ──
        const medicines = prescription.medicines || [];
        const tableTop = doc.y;
        const col1 = 50;   // #
        const col2 = 70;   // Medicine
        const col3 = 250;  // Dosage
        const col4 = 330;  // Frequency
        const col5 = 430;  // Duration

        // Table header
        doc.fontSize(9).font('Helvetica-Bold');
        doc.text('#', col1, tableTop, { width: 20 });
        doc.text('Medicine', col2, tableTop, { width: 170 });
        doc.text('Dosage', col3, tableTop, { width: 75 });
        doc.text('Frequency', col4, tableTop, { width: 95 });
        doc.text('Duration', col5, tableTop, { width: 115 });

        doc.moveDown(0.2);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(0.3).stroke('#ccc');
        doc.moveDown(0.3);

        // Medicine rows
        medicines.forEach((med, i) => {
          const rowY = doc.y;
          doc.fontSize(10).font('Helvetica-Bold');
          doc.text(`${i + 1}.`, col1, rowY, { width: 20 });
          doc.text(med.name || '', col2, rowY, { width: 170 });

          doc.font('Helvetica').fontSize(9);
          doc.text(med.dosage || '', col3, rowY, { width: 75 });
          doc.text(med.frequency || '', col4, rowY, { width: 95 });
          doc.text(med.duration || '', col5, rowY, { width: 115 });

          // Instructions below medicine name
          if (med.instructions) {
            doc.moveDown(0.1);
            doc.fontSize(8).fillColor('#666')
              .text(`  ${med.instructions}`, col2, doc.y, { width: 300 });
            doc.fillColor('#000');
          }

          // Before/after food
          if (med.beforeAfterFood) {
            const foodText = med.beforeAfterFood === 'before' ? '(Before food)' :
                           med.beforeAfterFood === 'with' ? '(With food)' : '(After food)';
            doc.fontSize(8).fillColor('#888').text(`  ${foodText}`, col2, doc.y, { width: 200 });
            doc.fillColor('#000');
          }

          doc.moveDown(0.5);
        });

        // ── Advice ──
        if (prescription.advice) {
          doc.moveDown(0.5);
          doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(0.3).stroke('#ccc');
          doc.moveDown(0.3);
          doc.fontSize(10).font('Helvetica-Bold').text('Advice: ');
          doc.fontSize(10).font('Helvetica').text(prescription.advice);
        }

        // ── Follow-up ──
        if (prescription.followUpDate) {
          doc.moveDown(0.5);
          doc.fontSize(10).font('Helvetica-Bold').text('Follow-up: ', { continued: true });
          doc.font('Helvetica').text(prescription.followUpDate);
        }

        // ── Signature ──
        doc.moveDown(3);
        doc.fontSize(10).font('Helvetica')
          .text('_______________________', 350, doc.y, { width: 195, align: 'right' });
        doc.text(`Dr. ${doctor?.name || prescription.doctorName || ''}`, 350, doc.y, { width: 195, align: 'right' });

        // ── Footer ──
        doc.fontSize(7).fillColor('#999')
          .text('Generated by ClinicOS', 50, doc.page.height - 50, { align: 'center', width: pageWidth });

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  generateClinicalNotesPDF({ record, patient, doctor, clinic }) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 40, bottom: 40, left: 50, right: 50 }
        });

        const buffers = [];
        doc.on('data', chunk => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', reject);

        const pageWidth = doc.page.width - 100;

        // ── Clinic Header ──
        doc.fontSize(18).font('Helvetica-Bold')
          .text(clinic?.name || 'Clinic', { align: 'center' });
        if (clinic?.address) {
          doc.fontSize(9).font('Helvetica')
            .text(typeof clinic.address === 'object'
              ? [clinic.address.street, clinic.address.city, clinic.address.state, clinic.address.pincode].filter(Boolean).join(', ')
              : clinic.address,
              { align: 'center' });
        }
        if (clinic?.phone) {
          doc.fontSize(9).text(`Phone: ${clinic.phone}`, { align: 'center' });
        }

        doc.moveDown(0.5);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(1).stroke('#333');
        doc.moveDown(0.3);

        doc.fontSize(14).font('Helvetica-Bold')
          .text('CLINICAL NOTES', { align: 'center' });
        doc.moveDown(0.5);

        // ── Patient & Doctor Info ──
        doc.fontSize(10);
        const infoY = doc.y;

        doc.font('Helvetica-Bold').text('Patient: ', 50, infoY, { continued: true });
        doc.font('Helvetica').text(patient?.name || 'N/A');

        const meta = [];
        if (patient?.gender) meta.push(patient.gender);
        if (patient?.dob) {
          const age = this.calculateAge(patient.dob);
          if (age) meta.push(`${age} yrs`);
        }
        if (patient?.bloodGroup) meta.push(`Blood: ${patient.bloodGroup}`);
        if (meta.length) doc.fontSize(9).text(meta.join(' | '));

        doc.fontSize(10).text(`Date: ${record.date || new Date().toISOString().split('T')[0]}`,
          350, infoY, { width: 195, align: 'right' });

        if (doctor) {
          doc.text(`Doctor: Dr. ${doctor.name || ''}`, 350, infoY + 14, { width: 195, align: 'right' });
        }

        doc.moveDown(1);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(0.5).stroke('#999');
        doc.moveDown(0.5);

        // ── Chief Complaint ──
        if (record.chiefComplaint) {
          doc.fontSize(11).font('Helvetica-Bold').text('Chief Complaint');
          doc.fontSize(10).font('Helvetica').text(record.chiefComplaint);
          doc.moveDown(0.5);
        }

        // ── Vitals ──
        const v = record.vitals;
        if (v && (v.bloodPressure || v.pulse || v.temperature || v.weight)) {
          doc.fontSize(11).font('Helvetica-Bold').text('Vitals');
          const vitalParts = [];
          if (v.bloodPressure) vitalParts.push(`BP: ${v.bloodPressure} mmHg`);
          if (v.pulse) vitalParts.push(`Pulse: ${v.pulse} bpm`);
          if (v.temperature) vitalParts.push(`Temp: ${v.temperature}°F`);
          if (v.weight) vitalParts.push(`Weight: ${v.weight} kg`);
          if (v.height) vitalParts.push(`Height: ${v.height} cm`);
          if (v.spo2) vitalParts.push(`SpO2: ${v.spo2}%`);
          doc.fontSize(10).font('Helvetica').text(vitalParts.join('  |  '));
          doc.moveDown(0.5);
        }

        // ── SOAP Notes ──
        const notes = record.notes || '';
        const soapSections = this.parseSOAP(notes);

        if (soapSections.subjective || record.examination || soapSections.objective) {
          // Subjective
          if (soapSections.subjective) {
            doc.fontSize(11).font('Helvetica-Bold').fillColor('#2563eb').text('Subjective');
            doc.fillColor('#000').fontSize(10).font('Helvetica').text(soapSections.subjective);
            doc.moveDown(0.4);
          }

          // Objective
          const objective = soapSections.objective || record.examination;
          if (objective) {
            doc.fontSize(11).font('Helvetica-Bold').fillColor('#2563eb').text('Objective');
            doc.fillColor('#000').fontSize(10).font('Helvetica').text(objective);
            doc.moveDown(0.4);
          }

          // Assessment
          if (soapSections.assessment) {
            doc.fontSize(11).font('Helvetica-Bold').fillColor('#2563eb').text('Assessment');
            doc.fillColor('#000').fontSize(10).font('Helvetica').text(soapSections.assessment);
            doc.moveDown(0.4);
          }

          // Plan
          if (soapSections.plan) {
            doc.fontSize(11).font('Helvetica-Bold').fillColor('#2563eb').text('Plan');
            doc.fillColor('#000').fontSize(10).font('Helvetica').text(soapSections.plan);
            doc.moveDown(0.4);
          }
        } else if (notes) {
          doc.fontSize(11).font('Helvetica-Bold').text('Notes');
          doc.fontSize(10).font('Helvetica').text(notes);
          doc.moveDown(0.4);
        }

        // ── Diagnosis ──
        if (record.diagnosis && record.diagnosis.length > 0) {
          doc.fontSize(11).font('Helvetica-Bold').fillColor('#000').text('Diagnosis');
          record.diagnosis.forEach((d, i) => {
            const diagText = typeof d === 'object' ? `${d.code || ''} - ${d.description || ''}` : d;
            doc.fontSize(10).font('Helvetica').text(`${i + 1}. ${diagText}`);
          });
          doc.moveDown(0.4);
        }

        // ── Signature ──
        doc.moveDown(3);
        doc.fontSize(10).font('Helvetica')
          .text('_______________________', 350, doc.y, { width: 195, align: 'right' });
        doc.text(`Dr. ${doctor?.name || ''}`, 350, doc.y, { width: 195, align: 'right' });

        // Footer
        doc.fontSize(7).fillColor('#999')
          .text('Generated by ClinicOS', 50, doc.page.height - 50, { align: 'center', width: pageWidth });

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  parseSOAP(notes) {
    const result = { subjective: '', objective: '', assessment: '', plan: '' };
    if (!notes) return result;

    const lines = notes.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('S:')) result.subjective = trimmed.substring(2).trim();
      else if (trimmed.startsWith('O:')) result.objective = trimmed.substring(2).trim();
      else if (trimmed.startsWith('A:')) result.assessment = trimmed.substring(2).trim();
      else if (trimmed.startsWith('P:')) result.plan = trimmed.substring(2).trim();
    }
    return result;
  }

  generateInvoicePDF({ invoice, patient, clinic }) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 40, bottom: 40, left: 50, right: 50 }
        });

        const buffers = [];
        doc.on('data', chunk => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', reject);

        const pageWidth = doc.page.width - 100;

        // ── Clinic Header ──
        doc.fontSize(18).font('Helvetica-Bold')
          .text(clinic?.name || 'Clinic', { align: 'center' });

        if (clinic?.address) {
          doc.fontSize(9).font('Helvetica')
            .text(typeof clinic.address === 'object'
              ? [clinic.address.street, clinic.address.city, clinic.address.state, clinic.address.pincode].filter(Boolean).join(', ')
              : clinic.address,
              { align: 'center' });
        }
        if (clinic?.phone) {
          doc.fontSize(9).text(`Phone: ${clinic.phone}`, { align: 'center' });
        }
        if (clinic?.gstin) {
          doc.fontSize(9).text(`GSTIN: ${clinic.gstin}`, { align: 'center' });
        }

        // Divider
        doc.moveDown(0.5);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(1).stroke('#333');
        doc.moveDown(0.5);

        // ── INVOICE Title ──
        const titleY = doc.y;
        doc.fontSize(16).font('Helvetica-Bold').text('INVOICE', 50, titleY);
        doc.fontSize(10).font('Helvetica')
          .text(`#${invoice.invoiceNumber || invoice.id?.slice(-8) || ''}`, 350, titleY, { width: 195, align: 'right' });
        doc.text(`Date: ${invoice.createdAt ? new Date(invoice.createdAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN')}`,
          350, titleY + 16, { width: 195, align: 'right' });

        doc.moveDown(1);

        // ── Patient Info ──
        doc.fontSize(10).font('Helvetica-Bold').text('Bill To:', 50, doc.y);
        doc.font('Helvetica').text(patient?.name || invoice.patientName || 'N/A');
        if (patient?.phone) doc.text(`Phone: ${patient.phone}`);
        if (patient?.address) {
          const addr = typeof patient.address === 'object'
            ? [patient.address.street, patient.address.city].filter(Boolean).join(', ')
            : patient.address;
          if (addr) doc.text(addr);
        }

        doc.moveDown(0.5);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(0.5).stroke('#999');
        doc.moveDown(0.5);

        // ── Line Items Table ──
        const items = invoice.items || [];
        const tableTop = doc.y;
        const col1 = 50;   // #
        const col2 = 70;   // Description
        const col3 = 330;  // Qty
        const col4 = 380;  // Rate
        const col5 = 460;  // Amount

        // Header
        doc.fontSize(9).font('Helvetica-Bold');
        doc.text('#', col1, tableTop, { width: 20 });
        doc.text('Description', col2, tableTop, { width: 250 });
        doc.text('Qty', col3, tableTop, { width: 45, align: 'center' });
        doc.text('Rate', col4, tableTop, { width: 75, align: 'right' });
        doc.text('Amount', col5, tableTop, { width: 85, align: 'right' });

        doc.moveDown(0.2);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(0.3).stroke('#ccc');
        doc.moveDown(0.3);

        // Rows
        items.forEach((item, i) => {
          const rowY = doc.y;
          const amount = (item.quantity || 1) * (item.unitPrice || item.amount || 0);
          doc.fontSize(10).font('Helvetica');
          doc.text(`${i + 1}.`, col1, rowY, { width: 20 });
          doc.text(item.description || item.name || '', col2, rowY, { width: 250 });
          doc.text(`${item.quantity || 1}`, col3, rowY, { width: 45, align: 'center' });
          doc.text(`₹${(item.unitPrice || item.amount || 0).toLocaleString('en-IN')}`, col4, rowY, { width: 75, align: 'right' });
          doc.text(`₹${amount.toLocaleString('en-IN')}`, col5, rowY, { width: 85, align: 'right' });
          doc.moveDown(0.6);
        });

        // ── Totals ──
        doc.moveDown(0.3);
        doc.moveTo(350, doc.y).lineTo(545, doc.y).lineWidth(0.5).stroke('#999');
        doc.moveDown(0.3);

        const subtotal = invoice.subtotal || invoice.total || 0;
        const discount = invoice.discount || 0;
        const gst = invoice.gst || 0;
        const total = invoice.total || 0;
        const paidAmount = invoice.paidAmount || 0;
        const balance = total - paidAmount;

        doc.fontSize(10).font('Helvetica');
        const totalsX = 350;
        const totalsValX = 460;
        const totalsW = 85;

        doc.text('Subtotal:', totalsX, doc.y, { width: 105 });
        doc.text(`₹${subtotal.toLocaleString('en-IN')}`, totalsValX, doc.y - 12, { width: totalsW, align: 'right' });

        if (discount > 0) {
          doc.text('Discount:', totalsX, doc.y, { width: 105 });
          doc.text(`-₹${discount.toLocaleString('en-IN')}`, totalsValX, doc.y - 12, { width: totalsW, align: 'right' });
        }

        if (gst > 0) {
          doc.text('GST:', totalsX, doc.y, { width: 105 });
          doc.text(`₹${gst.toLocaleString('en-IN')}`, totalsValX, doc.y - 12, { width: totalsW, align: 'right' });
        }

        doc.moveDown(0.2);
        doc.moveTo(350, doc.y).lineTo(545, doc.y).lineWidth(0.5).stroke('#333');
        doc.moveDown(0.3);

        doc.fontSize(12).font('Helvetica-Bold');
        doc.text('Total:', totalsX, doc.y, { width: 105 });
        doc.text(`₹${total.toLocaleString('en-IN')}`, totalsValX, doc.y - 14, { width: totalsW, align: 'right' });

        doc.moveDown(0.5);

        // Paid and Balance
        doc.fontSize(10).font('Helvetica');
        doc.text('Amount Paid:', totalsX, doc.y, { width: 105 });
        doc.fillColor('#16a34a').text(`₹${paidAmount.toLocaleString('en-IN')}`, totalsValX, doc.y - 12, { width: totalsW, align: 'right' });
        doc.fillColor('#000');

        if (balance > 0) {
          doc.text('Balance Due:', totalsX, doc.y, { width: 105 });
          doc.fillColor('#dc2626').font('Helvetica-Bold')
            .text(`₹${balance.toLocaleString('en-IN')}`, totalsValX, doc.y - 12, { width: totalsW, align: 'right' });
          doc.fillColor('#000').font('Helvetica');
        }

        // ── Payment Status Badge ──
        doc.moveDown(1.5);
        const status = invoice.paymentStatus || (balance <= 0 ? 'paid' : balance < total ? 'partial' : 'pending');
        const statusColors = { paid: '#16a34a', partial: '#ca8a04', pending: '#dc2626' };
        const statusLabels = { paid: 'PAID', partial: 'PARTIALLY PAID', pending: 'UNPAID' };

        doc.fontSize(14).font('Helvetica-Bold').fillColor(statusColors[status] || '#666')
          .text(statusLabels[status] || status.toUpperCase(), { align: 'center' });
        doc.fillColor('#000');

        // ── Payment Method ──
        if (invoice.payments?.length > 0) {
          doc.moveDown(0.5);
          doc.fontSize(9).font('Helvetica').fillColor('#666');
          invoice.payments.slice(-3).forEach(p => {
            doc.text(`Payment: ₹${(p.amount || 0).toLocaleString('en-IN')} via ${(p.method || 'cash').toUpperCase()} on ${p.date ? new Date(p.date).toLocaleDateString('en-IN') : 'N/A'}`, { align: 'center' });
          });
          doc.fillColor('#000');
        }

        // ── Notes ──
        if (invoice.notes) {
          doc.moveDown(1);
          doc.fontSize(9).font('Helvetica-Bold').text('Notes:');
          doc.font('Helvetica').text(invoice.notes);
        }

        // ── Footer ──
        doc.fontSize(7).fillColor('#999')
          .text('Generated by ClinicOS', 50, doc.page.height - 50, { align: 'center', width: pageWidth });

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  generateSummaryPDF({ summary, patient, clinic, type }) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 40, bottom: 40, left: 50, right: 50 }
        });

        const buffers = [];
        doc.on('data', chunk => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', reject);

        const pageWidth = doc.page.width - 100;

        // Clinic header
        if (clinic) {
          doc.fontSize(16).font('Helvetica-Bold').text(clinic.name || 'Clinic', { align: 'center' });
          if (clinic.address) {
            doc.fontSize(9).font('Helvetica').text(clinic.address, { align: 'center' });
          }
          const contactParts = [];
          if (clinic.phone) contactParts.push(`Phone: ${clinic.phone}`);
          if (clinic.email) contactParts.push(`Email: ${clinic.email}`);
          if (contactParts.length > 0) {
            doc.text(contactParts.join(' | '), { align: 'center' });
          }
          doc.moveDown(0.5);
          doc.moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
          doc.moveDown(0.5);
        }

        // Title
        const typeLabels = {
          referral_letter: 'REFERRAL LETTER',
          discharge_summary: 'DISCHARGE SUMMARY',
          treatment_summary: 'TREATMENT SUMMARY'
        };
        doc.fontSize(14).font('Helvetica-Bold')
          .text(typeLabels[type] || 'PATIENT SUMMARY', { align: 'center' });
        doc.moveDown(0.5);

        // Patient info
        if (patient) {
          doc.fontSize(10).font('Helvetica-Bold').text('Patient: ', { continued: true });
          doc.font('Helvetica').text(patient.name || 'N/A');
          const age = this.calculateAge(patient.dob);
          const details = [];
          if (age) details.push(`Age: ${age}`);
          if (patient.gender) details.push(`Gender: ${patient.gender}`);
          if (patient.phone) details.push(`Phone: ${patient.phone}`);
          if (details.length > 0) {
            doc.text(details.join(' | '));
          }
          doc.moveDown(0.5);
          doc.moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
          doc.moveDown(0.5);
        }

        // Summary content
        doc.fontSize(10).font('Helvetica');
        const lines = (summary || '').split('\n');
        for (const line of lines) {
          if (line.match(/^#{1,3}\s/) || line.match(/^[A-Z][A-Z\s]{3,}:?\s*$/)) {
            doc.moveDown(0.3);
            doc.font('Helvetica-Bold').text(line.replace(/^#+\s*/, ''));
            doc.font('Helvetica');
          } else if (line.startsWith('- ') || line.startsWith('* ')) {
            doc.text(`  ${line}`, { indent: 10 });
          } else {
            doc.text(line);
          }
        }

        // Footer
        doc.moveDown(1);
        doc.moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
        doc.moveDown(0.5);
        doc.fontSize(8).fillColor('#666666')
          .text(`Generated on ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })} | ClinicOS`, { align: 'center' });

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  calculateAge(dob) {
    if (!dob) return null;
    const birth = new Date(dob);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
    return age > 0 ? age : null;
  }
}

module.exports = new PDFService();
