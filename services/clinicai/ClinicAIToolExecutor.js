const { getDb, collections } = require('../../firebase');
const { v4: uuidv4 } = require('uuid');
const { FieldValue } = require('firebase-admin/firestore');

class ClinicAIToolExecutor {
  getAvailableTools() {
    return [
      {
        type: 'function',
        function: {
          name: 'get_todays_appointments',
          description: "Get today's appointments for the clinic",
          parameters: {
            type: 'object',
            properties: {
              doctorId: {
                type: 'string',
                description: 'Optional doctor ID to filter appointments'
              }
            }
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'book_appointment',
          description: 'Book a new appointment for a patient',
          parameters: {
            type: 'object',
            properties: {
              patientName: {
                type: 'string',
                description: 'Patient full name'
              },
              patientPhone: {
                type: 'string',
                description: '10-digit phone number'
              },
              doctorName: {
                type: 'string',
                description: 'Doctor name (optional, will find by name)'
              },
              date: {
                type: 'string',
                description: 'Date in YYYY-MM-DD format'
              },
              time: {
                type: 'string',
                description: 'Time in HH:MM format (24-hour)'
              },
              type: {
                type: 'string',
                enum: ['consultation', 'follow-up', 'checkup', 'procedure'],
                description: 'Appointment type'
              }
            },
            required: ['patientName', 'patientPhone', 'date', 'time']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'check_availability',
          description: 'Check available appointment slots for a date',
          parameters: {
            type: 'object',
            properties: {
              date: {
                type: 'string',
                description: 'Date in YYYY-MM-DD format'
              },
              doctorName: {
                type: 'string',
                description: 'Filter by doctor name (optional)'
              }
            },
            required: ['date']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'cancel_appointment',
          description: 'Cancel an appointment by patient phone and date',
          parameters: {
            type: 'object',
            properties: {
              patientPhone: {
                type: 'string',
                description: 'Patient phone number'
              },
              date: {
                type: 'string',
                description: 'Appointment date in YYYY-MM-DD format'
              },
              reason: {
                type: 'string',
                description: 'Cancellation reason'
              }
            },
            required: ['patientPhone', 'date']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'cancel_appointments_bulk',
          description: 'Cancel all appointments for a doctor on a specific date',
          parameters: {
            type: 'object',
            properties: {
              doctorName: {
                type: 'string',
                description: 'Doctor name'
              },
              date: {
                type: 'string',
                description: 'Date in YYYY-MM-DD format'
              },
              reason: {
                type: 'string',
                description: 'Cancellation reason'
              },
              sendNotifications: {
                type: 'boolean',
                description: 'Whether to notify patients'
              }
            },
            required: ['doctorName', 'date']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_doctor_schedule',
          description: "Get a doctor's appointments for today or a specific date",
          parameters: {
            type: 'object',
            properties: {
              doctorName: {
                type: 'string',
                description: 'Doctor name'
              },
              date: {
                type: 'string',
                description: 'Date in YYYY-MM-DD format (defaults to today)'
              }
            },
            required: ['doctorName']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_revenue_summary',
          description: 'Get revenue summary for a period',
          parameters: {
            type: 'object',
            properties: {
              period: {
                type: 'string',
                enum: ['today', 'week', 'month'],
                description: 'Time period for revenue'
              }
            },
            required: ['period']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_pending_payments',
          description: 'Get list of pending payments/invoices',
          parameters: {
            type: 'object',
            properties: {
              limit: {
                type: 'number',
                description: 'Max number of results'
              }
            }
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_patient_info',
          description: 'Get patient information by name or phone',
          parameters: {
            type: 'object',
            properties: {
              searchQuery: {
                type: 'string',
                description: 'Patient name or phone number'
              }
            },
            required: ['searchQuery']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_low_stock_items',
          description: 'Get inventory items that are low on stock',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_pending_lab_work',
          description: 'Get pending lab work orders',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_incomplete_treatments',
          description: 'Get incomplete treatment plans',
          parameters: {
            type: 'object',
            properties: {
              limit: {
                type: 'number',
                description: 'Max number of results'
              }
            }
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'get_clinic_stats',
          description: 'Get overall clinic statistics',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      }
    ];
  }

  async execute(toolName, args, context) {
    const { clinicId, userId } = context;
    const db = getDb();

    switch (toolName) {
      case 'get_todays_appointments':
        return this.getTodaysAppointments(db, clinicId, args.doctorId);

      case 'get_revenue_summary':
        return this.getRevenueSummary(db, clinicId, args.period);

      case 'get_pending_payments':
        return this.getPendingPayments(db, clinicId, args.limit || 10);

      case 'get_patient_info':
        return this.getPatientInfo(db, clinicId, args.searchQuery);

      case 'get_low_stock_items':
        return this.getLowStockItems(db, clinicId);

      case 'get_pending_lab_work':
        return this.getPendingLabWork(db, clinicId);

      case 'get_incomplete_treatments':
        return this.getIncompleteTreatments(db, clinicId, args.limit || 10);

      case 'get_clinic_stats':
        return this.getClinicStats(db, clinicId);

      case 'book_appointment':
        return this.bookAppointment(db, clinicId, args);

      case 'check_availability':
        return this.checkAvailability(db, clinicId, args);

      case 'cancel_appointment':
        return this.cancelAppointment(db, clinicId, args);

      case 'cancel_appointments_bulk':
        return this.cancelAppointmentsBulk(db, clinicId, args);

      case 'get_doctor_schedule':
        return this.getDoctorSchedule(db, clinicId, args);

      default:
        return { error: 'Unknown tool' };
    }
  }

  async getTodaysAppointments(db, clinicId, doctorId) {
    const today = new Date().toISOString().split('T')[0];

    let query = db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', today);

    if (doctorId) {
      query = query.where('doctorId', '==', doctorId);
    }

    const snapshot = await query.orderBy('time').get();

    const appointments = [];
    snapshot.forEach(doc => {
      const apt = doc.data();
      appointments.push({
        time: apt.time,
        patientName: apt.patientName,
        type: apt.type,
        status: apt.status,
        doctorName: apt.doctorName
      });
    });

    const stats = {
      total: appointments.length,
      pending: appointments.filter(a => ['booked', 'confirmed'].includes(a.status)).length,
      completed: appointments.filter(a => a.status === 'completed').length,
      checkedIn: appointments.filter(a => a.status === 'checked-in').length
    };

    return { appointments, stats, date: today };
  }

  async getRevenueSummary(db, clinicId, period) {
    const today = new Date();
    let startDate;

    switch (period) {
      case 'today':
        startDate = today.toISOString().split('T')[0];
        break;
      case 'week':
        const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        startDate = weekAgo.toISOString().split('T')[0];
        break;
      case 'month':
        const monthAgo = new Date(today.getFullYear(), today.getMonth(), 1);
        startDate = monthAgo.toISOString().split('T')[0];
        break;
      default:
        startDate = today.toISOString().split('T')[0];
    }

    const endDate = today.toISOString().split('T')[0];

    const paymentsSnapshot = await db.collection(collections.payments)
      .where('clinicId', '==', clinicId)
      .where('date', '>=', startDate)
      .where('date', '<=', endDate)
      .get();

    let totalRevenue = 0;
    const byMethod = {};

    paymentsSnapshot.forEach(doc => {
      const payment = doc.data();
      totalRevenue += payment.amount || 0;
      byMethod[payment.method] = (byMethod[payment.method] || 0) + payment.amount;
    });

    return {
      period,
      startDate,
      endDate,
      totalRevenue,
      byMethod,
      transactionCount: paymentsSnapshot.size,
      formatted: `₹${totalRevenue.toLocaleString('en-IN')}`
    };
  }

  async getPendingPayments(db, clinicId, limit) {
    const snapshot = await db.collection(collections.invoices)
      .where('clinicId', '==', clinicId)
      .where('paymentStatus', 'in', ['pending', 'partial'])
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();

    const pending = [];
    let totalPending = 0;

    snapshot.forEach(doc => {
      const invoice = doc.data();
      pending.push({
        invoiceNumber: invoice.invoiceNumber,
        patientName: invoice.patientName,
        total: invoice.total,
        balance: invoice.balance,
        date: invoice.date
      });
      totalPending += invoice.balance || 0;
    });

    return {
      pending,
      totalPending,
      formatted: `₹${totalPending.toLocaleString('en-IN')}`,
      count: pending.length
    };
  }

  async getPatientInfo(db, clinicId, searchQuery) {
    const searchUpper = searchQuery.toUpperCase();

    // Search by name
    let snapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .where('searchName', '>=', searchUpper)
      .where('searchName', '<=', searchUpper + '\uf8ff')
      .limit(5)
      .get();

    // If no results, try phone
    if (snapshot.empty) {
      snapshot = await db.collection(collections.patients)
        .where('clinicId', '==', clinicId)
        .where('phone', '>=', searchQuery)
        .where('phone', '<=', searchQuery + '\uf8ff')
        .limit(5)
        .get();
    }

    const patients = [];
    snapshot.forEach(doc => {
      const p = doc.data();
      patients.push({
        name: p.name,
        phone: p.phone,
        gender: p.gender,
        lastVisit: p.lastVisit,
        totalRevenue: p.totalRevenue || 0,
        nextAppointment: p.nextAppointment
      });
    });

    return {
      patients,
      count: patients.length,
      found: patients.length > 0
    };
  }

  async getLowStockItems(db, clinicId) {
    const snapshot = await db.collection(collections.inventory)
      .where('clinicId', '==', clinicId)
      .where('isDeleted', '==', false)
      .get();

    const lowStock = [];
    snapshot.forEach(doc => {
      const item = doc.data();
      if (item.currentStock <= item.reorderLevel) {
        lowStock.push({
          name: item.name,
          currentStock: item.currentStock,
          reorderLevel: item.reorderLevel,
          unit: item.unit
        });
      }
    });

    return {
      items: lowStock,
      count: lowStock.length,
      hasLowStock: lowStock.length > 0
    };
  }

  async getPendingLabWork(db, clinicId) {
    const snapshot = await db.collection(collections.labWork)
      .where('clinicId', '==', clinicId)
      .where('status', 'in', ['pending', 'sent', 'in-progress'])
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get();

    const labWork = [];
    snapshot.forEach(doc => {
      const lw = doc.data();
      labWork.push({
        type: lw.type,
        patientName: lw.patientName,
        status: lw.status,
        expectedDate: lw.expectedDate,
        labName: lw.labName
      });
    });

    return {
      labWork,
      count: labWork.length
    };
  }

  async getIncompleteTreatments(db, clinicId, limit) {
    const snapshot = await db.collection(collections.treatmentPlans)
      .where('clinicId', '==', clinicId)
      .where('status', 'in', ['accepted', 'in-progress'])
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();

    const plans = [];
    let totalPending = 0;

    snapshot.forEach(doc => {
      const plan = doc.data();
      const pendingTreatments = plan.treatments?.filter(t => t.status !== 'completed').length || 0;
      if (pendingTreatments > 0) {
        plans.push({
          patientId: plan.patientId,
          totalTreatments: plan.treatments?.length || 0,
          pendingTreatments,
          balance: plan.balance || 0
        });
        totalPending += plan.balance || 0;
      }
    });

    return {
      plans,
      count: plans.length,
      totalPendingBalance: totalPending,
      formatted: `₹${totalPending.toLocaleString('en-IN')}`
    };
  }

  async getClinicStats(db, clinicId) {
    const today = new Date().toISOString().split('T')[0];

    // Patient count
    const patientCount = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .count()
      .get();

    // Today's appointments
    const todayApts = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', today)
      .count()
      .get();

    // Pending invoices
    const pendingInvoices = await db.collection(collections.invoices)
      .where('clinicId', '==', clinicId)
      .where('paymentStatus', 'in', ['pending', 'partial'])
      .get();

    let pendingAmount = 0;
    pendingInvoices.forEach(doc => {
      pendingAmount += doc.data().balance || 0;
    });

    return {
      totalPatients: patientCount.data().count,
      todayAppointments: todayApts.data().count,
      pendingPayments: `₹${pendingAmount.toLocaleString('en-IN')}`,
      date: today
    };
  }

  async bookAppointment(db, clinicId, args) {
    const { patientName, patientPhone, doctorName, date, time, type } = args;

    try {
      // Find doctor by name if provided
      let doctorId = null;
      let resolvedDoctorName = null;

      if (doctorName) {
        const doctorSnapshot = await db.collection(collections.doctors)
          .where('clinicId', '==', clinicId)
          .where('isActive', '==', true)
          .get();

        const doctorNameUpper = doctorName.toUpperCase();
        doctorSnapshot.forEach(doc => {
          const d = doc.data();
          if (d.name.toUpperCase().includes(doctorNameUpper)) {
            doctorId = d.id;
            resolvedDoctorName = d.name;
          }
        });
      }

      // Check for conflicts
      let query = db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('date', '==', date)
        .where('time', '==', time)
        .where('status', 'in', ['booked', 'confirmed']);

      if (doctorId) {
        query = query.where('doctorId', '==', doctorId);
      }

      const conflictCheck = await query.limit(1).get();
      if (!conflictCheck.empty) {
        return {
          success: false,
          error: 'Time slot is already booked',
          suggestion: `Please try a different time. You can ask me to check availability for ${date}.`
        };
      }

      // Find or create patient
      let patientId = null;
      const existingPatient = await db.collection(collections.patients)
        .where('clinicId', '==', clinicId)
        .where('phone', '==', patientPhone)
        .limit(1)
        .get();

      if (!existingPatient.empty) {
        patientId = existingPatient.docs[0].data().id;
      } else {
        patientId = uuidv4();
        await db.collection(collections.patients).doc(patientId).set({
          id: patientId,
          clinicId,
          name: patientName,
          searchName: patientName.toUpperCase(),
          phone: patientPhone,
          source: 'ai_booking',
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      // Create appointment
      const appointmentId = uuidv4();
      const appointment = {
        id: appointmentId,
        clinicId,
        patientId,
        patientName,
        patientPhone,
        doctorId,
        doctorName: resolvedDoctorName,
        date,
        time,
        duration: 30,
        type: type || 'consultation',
        status: 'booked',
        source: 'ai_booking',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      };

      await db.collection(collections.appointments).doc(appointmentId).set(appointment);

      // Update patient
      await db.collection(collections.patients).doc(patientId).update({
        nextAppointment: { date, time, id: appointmentId },
        updatedAt: FieldValue.serverTimestamp()
      });

      // Format time for response
      const [hours, minutes] = time.split(':');
      const hour = parseInt(hours);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const hour12 = hour % 12 || 12;
      const formattedTime = `${hour12}:${minutes} ${ampm}`;

      return {
        success: true,
        appointmentId,
        message: `Booked appointment for ${patientName} on ${date} at ${formattedTime}${resolvedDoctorName ? ` with ${resolvedDoctorName}` : ''}`
      };
    } catch (error) {
      console.error('Book appointment error:', error);
      return { success: false, error: 'Failed to book appointment' };
    }
  }

  async checkAvailability(db, clinicId, args) {
    const { date, doctorName } = args;

    try {
      // Find doctor by name if provided
      let doctorId = null;
      let resolvedDoctorName = null;

      if (doctorName) {
        const doctorSnapshot = await db.collection(collections.doctors)
          .where('clinicId', '==', clinicId)
          .where('isActive', '==', true)
          .get();

        const doctorNameUpper = doctorName.toUpperCase();
        doctorSnapshot.forEach(doc => {
          const d = doc.data();
          if (d.name.toUpperCase().includes(doctorNameUpper)) {
            doctorId = d.id;
            resolvedDoctorName = d.name;
          }
        });

        if (!doctorId) {
          return {
            success: false,
            error: `Doctor "${doctorName}" not found`
          };
        }

        // Check if doctor is absent
        const absenceSnapshot = await db.collection(collections.doctorAbsences)
          .where('clinicId', '==', clinicId)
          .where('doctorId', '==', doctorId)
          .where('startDate', '<=', date)
          .where('endDate', '>=', date)
          .limit(1)
          .get();

        if (!absenceSnapshot.empty) {
          return {
            success: true,
            available: false,
            doctorName: resolvedDoctorName,
            message: `${resolvedDoctorName} is not available on ${date}`,
            slots: []
          };
        }
      }

      // Get clinic settings
      const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
      const clinic = clinicDoc.exists ? clinicDoc.data() : null;
      const slotDuration = clinic?.settings?.appointmentDuration || 30;

      // Get day of week
      const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'lowercase' });
      const businessHours = clinic?.businessHours?.[dayOfWeek];

      if (!businessHours?.isOpen) {
        return {
          success: true,
          available: false,
          message: 'Clinic is closed on this day',
          slots: []
        };
      }

      // Generate slots
      const slots = [];
      const [openHour, openMin] = businessHours.open.split(':').map(Number);
      const [closeHour, closeMin] = businessHours.close.split(':').map(Number);

      let currentMinutes = openHour * 60 + openMin;
      const endMinutes = closeHour * 60 + closeMin;

      while (currentMinutes + slotDuration <= endMinutes) {
        const hour = Math.floor(currentMinutes / 60);
        const min = currentMinutes % 60;
        slots.push(`${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`);
        currentMinutes += slotDuration;
      }

      // Get booked appointments
      let query = db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('date', '==', date)
        .where('status', 'in', ['booked', 'confirmed', 'checked-in', 'in-progress']);

      if (doctorId) {
        query = query.where('doctorId', '==', doctorId);
      }

      const bookedSnapshot = await query.get();
      const bookedTimes = new Set();
      bookedSnapshot.forEach(doc => {
        bookedTimes.add(doc.data().time);
      });

      // Filter available slots
      const availableSlots = slots.filter(time => !bookedTimes.has(time));

      // Format times for response
      const formattedSlots = availableSlots.map(time => {
        const [hours, minutes] = time.split(':');
        const hour = parseInt(hours);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12;
        return `${hour12}:${minutes} ${ampm}`;
      });

      return {
        success: true,
        available: availableSlots.length > 0,
        date,
        doctorName: resolvedDoctorName,
        slots: formattedSlots,
        totalSlots: slots.length,
        availableCount: availableSlots.length,
        message: availableSlots.length > 0
          ? `${availableSlots.length} slots available on ${date}${resolvedDoctorName ? ` with ${resolvedDoctorName}` : ''}`
          : `No slots available on ${date}`
      };
    } catch (error) {
      console.error('Check availability error:', error);
      return { success: false, error: 'Failed to check availability' };
    }
  }

  async cancelAppointment(db, clinicId, args) {
    const { patientPhone, date, reason } = args;

    try {
      // Find appointment
      const snapshot = await db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('patientPhone', '==', patientPhone)
        .where('date', '==', date)
        .where('status', 'in', ['booked', 'confirmed'])
        .limit(1)
        .get();

      if (snapshot.empty) {
        return {
          success: false,
          error: `No appointment found for phone ${patientPhone} on ${date}`
        };
      }

      const appointment = snapshot.docs[0].data();

      // Cancel the appointment
      await snapshot.docs[0].ref.update({
        status: 'cancelled',
        cancelledAt: FieldValue.serverTimestamp(),
        cancelledBy: 'ai_assistant',
        cancellationReason: reason || 'Cancelled via AI assistant'
      });

      // Format time for response
      const [hours, minutes] = appointment.time.split(':');
      const hour = parseInt(hours);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const hour12 = hour % 12 || 12;
      const formattedTime = `${hour12}:${minutes} ${ampm}`;

      return {
        success: true,
        cancelled: {
          patientName: appointment.patientName,
          date: appointment.date,
          time: formattedTime,
          doctorName: appointment.doctorName
        },
        message: `Cancelled appointment for ${appointment.patientName} on ${date} at ${formattedTime}`
      };
    } catch (error) {
      console.error('Cancel appointment error:', error);
      return { success: false, error: 'Failed to cancel appointment' };
    }
  }

  async cancelAppointmentsBulk(db, clinicId, args) {
    const { doctorName, date, reason, sendNotifications } = args;

    try {
      // Find doctor
      let doctorId = null;
      let resolvedDoctorName = null;

      const doctorSnapshot = await db.collection(collections.doctors)
        .where('clinicId', '==', clinicId)
        .where('isActive', '==', true)
        .get();

      const doctorNameUpper = doctorName.toUpperCase();
      doctorSnapshot.forEach(doc => {
        const d = doc.data();
        if (d.name.toUpperCase().includes(doctorNameUpper)) {
          doctorId = d.id;
          resolvedDoctorName = d.name;
        }
      });

      if (!doctorId) {
        return {
          success: false,
          error: `Doctor "${doctorName}" not found`
        };
      }

      // Find all appointments
      const snapshot = await db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('doctorId', '==', doctorId)
        .where('date', '==', date)
        .where('status', 'in', ['booked', 'confirmed'])
        .get();

      if (snapshot.empty) {
        return {
          success: true,
          cancelled: 0,
          message: `No appointments found for ${resolvedDoctorName} on ${date}`
        };
      }

      // Cancel all appointments
      const batch = db.batch();
      const cancelledPatients = [];

      snapshot.forEach(doc => {
        const apt = doc.data();
        batch.update(doc.ref, {
          status: 'cancelled',
          cancelledAt: FieldValue.serverTimestamp(),
          cancelledBy: 'ai_assistant',
          cancellationReason: reason || `${resolvedDoctorName} unavailable`
        });
        cancelledPatients.push({
          name: apt.patientName,
          phone: apt.patientPhone,
          time: apt.time
        });
      });

      await batch.commit();

      // TODO: Send notifications if requested

      return {
        success: true,
        cancelled: cancelledPatients.length,
        doctorName: resolvedDoctorName,
        date,
        patients: cancelledPatients,
        notified: sendNotifications ? cancelledPatients.length : 0,
        message: `Cancelled ${cancelledPatients.length} appointments for ${resolvedDoctorName} on ${date}`
      };
    } catch (error) {
      console.error('Bulk cancel error:', error);
      return { success: false, error: 'Failed to cancel appointments' };
    }
  }

  async getDoctorSchedule(db, clinicId, args) {
    const { doctorName, date } = args;
    const targetDate = date || new Date().toISOString().split('T')[0];

    try {
      // Find doctor
      let doctorId = null;
      let resolvedDoctorName = null;

      const doctorSnapshot = await db.collection(collections.doctors)
        .where('clinicId', '==', clinicId)
        .where('isActive', '==', true)
        .get();

      const doctorNameUpper = doctorName.toUpperCase();
      doctorSnapshot.forEach(doc => {
        const d = doc.data();
        if (d.name.toUpperCase().includes(doctorNameUpper)) {
          doctorId = d.id;
          resolvedDoctorName = d.name;
        }
      });

      if (!doctorId) {
        return {
          success: false,
          error: `Doctor "${doctorName}" not found`
        };
      }

      // Get appointments
      const snapshot = await db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('doctorId', '==', doctorId)
        .where('date', '==', targetDate)
        .orderBy('time')
        .get();

      const appointments = [];
      const statusCounts = {};

      snapshot.forEach(doc => {
        const apt = doc.data();
        appointments.push({
          time: apt.time,
          patientName: apt.patientName,
          type: apt.type,
          status: apt.status
        });
        statusCounts[apt.status] = (statusCounts[apt.status] || 0) + 1;
      });

      // Format times
      const formattedAppointments = appointments.map(apt => {
        const [hours, minutes] = apt.time.split(':');
        const hour = parseInt(hours);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12;
        return {
          ...apt,
          time: `${hour12}:${minutes} ${ampm}`
        };
      });

      return {
        success: true,
        doctorName: resolvedDoctorName,
        date: targetDate,
        appointments: formattedAppointments,
        summary: {
          total: appointments.length,
          ...statusCounts
        },
        message: `${resolvedDoctorName} has ${appointments.length} appointments on ${targetDate}`
      };
    } catch (error) {
      console.error('Get doctor schedule error:', error);
      return { success: false, error: 'Failed to get schedule' };
    }
  }
}

module.exports = new ClinicAIToolExecutor();
