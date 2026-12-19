export default async function exportExcel({
      rows,
      months,
      state,
      total,
      list,
      E
    }) {

    try {

      const Excel =
        (await import('exceljs')).default;

      const book = new Excel.Workbook();

      book.creator = 'Alfred Kastler';

      const sheet = book.addWorksheet(

        'Mensualités',

        {
          views: [
            {
              state: 'frozen',
              xSplit: 2,
              ySplit: 1
            }
          ]
        }
      );

      sheet.addRow([

        'Année',
        'Élève',
        'Massar',
        'Niveau',
        'Tarif DH',
        'Versé annuel',
        'Reste annuel',

        ...months.flatMap(m => [
          m,
          m + ' versé',
          m + ' reste'
        ])

      ]);

      for (const x of rows) {

        const line = sheet.addRow([

          list.year,

          String(x.name || ''),

          String(x.code || ''),

          String(x.level || ''),

          x.du ? x.du / 100 : null,

          x.error
            ? null
            : total(x) / 100,

          x.error
            ? null
            : (10 * x.du - total(x)) / 100,

          ...months.flatMap((m, i) => [

            state(x, i),

            x.error
              ? null
              : x.paid[i] / 100,

            x.error
              ? null
              : (x.du - x.paid[i]) / 100

          ])

        ]);

        months.forEach((m, i) => {

          const cell =
            line.getCell(8 + i * 3);

          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: {

              argb: x.error

                ? 'FFE2E8F0'

                : state(x, i) === 'Payé'

                  ? 'FFDCFCE7'

                  : 'FFFFEDD5'

            }
          };

        });
      }

      sheet.columns.forEach((column, i) => {

        column.width =
          i === 1 ? 34 : 17;

      });

      sheet.getRow(1).height = 26;

      sheet.getRow(1).eachCell(cell => {

        cell.font = {
          bold: true,
          color: {
            argb: 'FFFFFFFF'
          }
        };

        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: 'FF4338CA'
          }
        };

        cell.alignment = {
          horizontal: 'center',
          vertical: 'middle'
        };

      });

      sheet.autoFilter = 'A1:AK1';

      const buffer =
        await book.xlsx.writeBuffer();

      const blob = new Blob(
        [buffer],
        {
          type:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }
      );

      const a =
        document.createElement('a');

      a.href =
        URL.createObjectURL(blob);

      a.download =
        'Paiements-' +
        list.year.replace('/', '-') +
        '.xlsx';

      document.body.appendChild(a);

      a.click();

      a.remove();

      setTimeout(
        () => URL.revokeObjectURL(a.href),
        60000
      );

    } catch (err) {

      E(
        'Export impossible : ' +
        err.message
      );

    }
  }

  // ====================================
  // FILTRES
  // ====================================

  