import Charts
import SwiftUI
import TrackerCore

struct TransfersView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var transfers: [Transfer] = []
    @State private var toDelete: Transfer?

    var body: some View {
        Page {
            HStack {
                Text("Déplacer de l'argent entre vos comptes ne change pas votre patrimoine.").foregroundStyle(Theme.secondary)
                Spacer()
                Button("Enregistrer un virement") { model.sheet = .transfer }
            }
            if transfers.isEmpty {
                ContentUnavailableView("Aucun virement pour l'instant", systemImage: "arrow.left.arrow.right.circle",
                                       description: Text("Enregistrez un virement pour déplacer de la valeur entre vos comptes."))
            } else {
                PageSection(title: "Du plus récent au plus ancien") {
                    ForEach(transfers) { transfer in
                        row(transfer)
                        Hairline()
                    }
                }
            }
        }
        .task(id: model.revision) { transfers = model.load([]) { try store.transfers() } }
        .confirmationDialog("Supprimer ce virement ?", isPresented: Binding(get: { toDelete != nil }, set: { if !$0 { toDelete = nil } }),
                            presenting: toDelete) { transfer in
            Button("Supprimer", role: .destructive) { model.perform { try store.deleteTransfer(transfer.id) } }
        } message: { transfer in
            Text("Les soldes des comptes reviennent en arrière" + (transfer.transactionId == nil ? "." : ", et la transaction liée est supprimée."))
        }
    }

    private func row(_ transfer: Transfer) -> some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(transfer.fromName ?? "Externe")
                    Image(systemName: "arrow.right").foregroundStyle(Theme.secondary).accessibilityLabel("vers")
                    Text(transfer.toName ?? "Externe")
                }
                Text([Format.day(transfer.date), transfer.note, transfer.transactionId == nil ? nil : "compté en trésorerie"]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(Theme.secondary)
            }
            Spacer()
            Money(transfer.amount).fontWeight(.medium)
            Button { toDelete = transfer } label: { Image(systemName: "trash") }
                .buttonStyle(.borderless).accessibilityLabel("Supprimer le virement du \(Format.day(transfer.date))")
        }
    }
}

struct InvestmentsView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var snapshots: [InvestmentSnapshot] = []
    @State private var toDelete: InvestmentSnapshot?

    var body: some View {
        Page {
            HStack {
                Text("Notez de temps en temps la valeur de tout votre portefeuille.").foregroundStyle(Theme.secondary)
                Spacer()
                Button("Ajouter un relevé") { model.sheet = .investment }
            }
            if let first = snapshots.first, let last = snapshots.last {
                PageSection(title: "Valeur du portefeuille") {
                    Money(last.value).font(.system(size: 52, weight: .medium, design: .serif))
                    if snapshots.count > 1 {
                        if first.value > 0 { change(from: first, to: last) }
                        chart
                    } else {
                        Text("Ajoutez un deuxième relevé pour voir l'évolution.").foregroundStyle(Theme.secondary)
                    }
                }
                PageSection(title: "Relevés") {
                    ForEach(snapshots.reversed()) { snapshot in
                        HStack(spacing: 14) {
                            Text(Format.day(snapshot.date)).frame(width: 110, alignment: .leading)
                            Text(snapshot.note ?? "").foregroundStyle(Theme.secondary).lineLimit(1)
                            Spacer()
                            Money(snapshot.value)
                            Button { toDelete = snapshot } label: { Image(systemName: "trash") }
                                .buttonStyle(.borderless).accessibilityLabel("Supprimer le relevé du \(Format.day(snapshot.date))")
                        }
                        Hairline()
                    }
                }
            } else {
                ContentUnavailableView("Aucun relevé", systemImage: "chart.xyaxis.line",
                                       description: Text("Ajoutez un premier relevé pour suivre votre portefeuille."))
            }
        }
        .task(id: model.revision) { snapshots = model.load([]) { try store.investmentSnapshots() } }
        .confirmationDialog("Supprimer ce relevé ?", isPresented: Binding(get: { toDelete != nil }, set: { if !$0 { toDelete = nil } }),
                            presenting: toDelete) { snapshot in
            Button("Supprimer", role: .destructive) { model.perform { try store.deleteInvestmentSnapshot(snapshot.id) } }
        } message: { Text("Relevé du \(Format.day($0.date)). Cette action est irréversible.") }
    }

    private func change(from first: InvestmentSnapshot, to last: InvestmentSnapshot) -> some View {
        let difference = last.value - first.value
        let percent = Format.change(Double(difference) / Double(first.value) * 100)
        return HStack(spacing: 6) {
            Text("\(difference < 0 ? "−" : "+")\(model.short(abs(difference))) (\(percent))").fontWeight(.medium)
                .foregroundStyle(difference < 0 ? Theme.expense : Theme.income)
            Text("depuis le \(Format.day(first.date)), versements compris").foregroundStyle(Theme.secondary)
        }
    }

    private var chart: some View {
        Chart(snapshots) {
            LineMark(x: .value("Date", Day.date(from: $0.date) ?? .now), y: .value("Valeur", Double($0.value) / 100))
                .foregroundStyle(Theme.series)
            PointMark(x: .value("Date", Day.date(from: $0.date) ?? .now), y: .value("Valeur", Double($0.value) / 100))
                .foregroundStyle(Theme.series).symbolSize(20)
        }
        .chartYScale(domain: .automatic(includesZero: false))
        .moneyAxis(hidden: model.hidesAmounts)
        .frame(height: 240)
    }
}
