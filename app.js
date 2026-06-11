// ==========================================================================
// DATABRICKS LAKEHOUSE ACADEMY - INTERACTIVE SIMULATOR LOGIC (ENGLISH)
// ==========================================================================

// Global State
const state = {
    activeCloud: 'azure',
    deltaVersion: 2,
    pipelineStep: 0, // 0: Empty, 1: Bronze loaded, 2: Silver loaded, 3: Gold loaded
    unity: {
        engineer: { select: true, modify: true, owner: true },
        analyst: { select: true, modify: false, owner: false },
        scientist: { select: true, modify: false, owner: false }
    },
    lineageSelected: null,
    dbu: {
        workload: 'jobs',
        serverless: true,
        workers: 4,
        instanceSize: 'small',
        hours: 120
    },
    sandbox: {
        step: 1,
        clusterRunning: false,
        notebookAttached: false,
        completed: false
    }
};

// Raw Simulated Data (English)
const BRONZE_DATA_MOCK = [
    { ts: "2026-06-02 15:30:12", id: "C-902", prod: "Laptop Pro 15", amt: "1250.00", state: "RAW" },
    { ts: "2026-06-02 15:31:45", id: "C-104", prod: "Bluetooth Headphones", amt: "89.90", state: "RAW" },
    { ts: "2026-06-02 15:32:01", id: "C-902", prod: "NULL", amt: "-45.00", state: "CORRUPT" }, // Error: null product + negative amount
    { ts: "2026-06-02 15:33:10", id: "C-305", prod: "RGB Mechanical Keyboard", amt: "120.00", state: "RAW" },
    { ts: "2026-06-02 15:34:55", id: "C-208", prod: "4K Ultrawide Monitor", amt: "NULL", state: "CORRUPT" } // Error: Null price
];

const SILVER_DATA_MOCK = [
    { date: "2026-06-02", id: "C-902", prod: "Laptop Pro 15", amt: "1125.00", valid: "YES" }, // Applied discount
    { date: "2026-06-02", id: "C-104", prod: "Bluetooth Headphones", amt: "89.90", valid: "YES" },
    { date: "2026-06-02", id: "C-305", prod: "RGB Mechanical Keyboard", amt: "120.00", valid: "YES" }
];

const GOLD_DATA_MOCK = [
    { prod: "Laptop Pro 15", total: "1125.00", txs: "1", avg: "1125.00" },
    { prod: "RGB Mechanical Keyboard", total: "120.00", txs: "1", avg: "120.00" },
    { prod: "Bluetooth Headphones", total: "89.90", txs: "1", avg: "89.90" }
];

// Time Travel Simulation History
const DELTA_VERSIONS = {
    0: {
        bronze: [],
        silver: [],
        gold: [],
        txs: [
            "v0: CREATE TABLE - Schema metadata initialized."
        ]
    },
    1: {
        bronze: BRONZE_DATA_MOCK,
        silver: [],
        gold: [],
        txs: [
            "v0: CREATE TABLE - Schema metadata initialized.",
            "v1: INSERT INTO - Ingested 5 raw records from raw JSON."
        ]
    },
    2: {
        bronze: BRONZE_DATA_MOCK,
        silver: SILVER_DATA_MOCK,
        gold: GOLD_DATA_MOCK,
        txs: [
            "v0: CREATE TABLE - Schema metadata initialized.",
            "v1: INSERT INTO - Ingested 5 raw records from raw JSON.",
            "v2: OPTIMIZE & UPDATE - Handled nulls, validated format, and built aggregation view."
        ]
    }
};

// ==========================================================================
// CORE INITIALIZATION & TAB NAVIGATION
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
    // Tab switching setup
    const tabs = document.querySelectorAll(".nav-tab");
    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            tabs.forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            
            const targetPanel = tab.getAttribute("data-tab");
            document.querySelectorAll(".tab-panel").forEach(panel => {
                panel.classList.remove("active");
            });
            document.getElementById(targetPanel).classList.add("active");
        });
    });

    // Initialize Default States
    setCloud('azure');
    selectStackLayer('ai');
    calculateDBUs();
});

// ==========================================================================
// MODULE 1: LAKEHOUSE CONCEPT & CLOUD SELECTOR
// ==========================================================================

function setCloud(cloud) {
    state.activeCloud = cloud;
    
    // Update body class
    document.body.className = '';
    document.body.classList.add(`cloud-${cloud}`);
    
    // Update active class in selector buttons
    document.querySelectorAll(".cloud-btn").forEach(btn => btn.classList.remove("active"));
    document.getElementById(`btn-${cloud}`).classList.add("active");
    
    // Update cloud name in DBU Calculator
    const cloudNames = { azure: 'Azure', aws: 'AWS', gcp: 'GCP' };
    const billCloud = document.getElementById("billing-cloud-name");
    if (billCloud) {
        billCloud.innerText = cloudNames[cloud];
    }
    
    // Recalculate billing values for that cloud
    calculateDBUs();
}

const STACK_LAYERS_INFO = {
    ai: {
        title: "Artificial Intelligence & BI (Genie, AI/BI, MLflow)",
        desc: "The top layer allows business analysts, data scientists, and executives to interact directly with governed data assets. Databricks Genie is a natural language assistant that compiles business requests into efficient Spark SQL queries on the fly. MLflow manages the end-to-end Machine Learning lifecycle (runs, parameters, model registries), making it easy to deploy Generative AI and RAG (Retrieval-Augmented Generation) setups securely."
    },
    governance: {
        title: "Unified Governance (Unity Catalog)",
        desc: "Unity Catalog is the core data governance engine of Databricks. It centralizes user access controls, column-level security policies, and tables data lineage across multi-cloud setups. Instead of configuring separate IAM configurations on AWS, Azure, and Google Cloud, Unity Catalog lets you govern all resources (tables, directories, AI models) using a unified ANSI SQL syntax."
    },
    engine: {
        title: "Distributed Compute Engine (Apache Spark & Serverless)",
        desc: "Apache Spark powers the high-performance distributed computing capabilities of Databricks. The engine is accelerated using Photon (a vector execution engine written in C++). In the Serverless model, computing clusters spin up in under 2 seconds, scale transparently depending on query volume, and shut down immediately when idle, preventing cloud provider waste."
    },
    storage: {
        title: "Storage & Reliability (Delta Lake)",
        desc: "Delta Lake is the open-source storage format that underpins the Lakehouse pattern. Writing optimized Parquet files alongside a JSON transaction log, Delta Lake implements full ACID transactions, Time Travel version audits (to read previous table state), and the structured Medallion pipeline (Bronze/Silver/Gold) directly on top of object storage."
    },
    cloud: {
        title: "Cloud Storage Object Layer (Azure ADLS / AWS S3 / GCP Storage)",
        desc: "The underlying object store where your physical files reside. Databricks decouples storage from compute, allowing you to store petabytes of data inside low-cost S3, Azure Blob, or Google Cloud buckets, only starting computing resources when you need to transform or run analytical queries against the files."
    }
};

function selectStackLayer(layer) {
    // Remove active styles on all stack blocks
    document.querySelectorAll(".stack-layer").forEach(el => {
        el.classList.remove("active-pulse");
    });
    
    // Highlight the selected block
    const element = document.querySelector(`.layer-${layer}`);
    if (element) {
        element.classList.add("active-pulse");
    }
    
    // Populate the info box
    const infoBox = document.getElementById("stack-info-box");
    const info = STACK_LAYERS_INFO[layer];
    if (info) {
        infoBox.innerHTML = `
            <h4>${info.title}</h4>
            <p>${info.desc}</p>
        `;
    }
}

// ==========================================================================
// MODULE 2: DELTA LAKE SIMULATOR (MEDALLION & TIMETRAVEL)
// ==========================================================================

function updateDeltaUI() {
    const bronzeTable = document.getElementById("table-bronze-body");
    const silverTable = document.getElementById("table-silver-body");
    const goldTable = document.getElementById("table-gold-body");
    
    // 1. Bronze Table Render
    if (state.pipelineStep >= 1) {
        bronzeTable.innerHTML = BRONZE_DATA_MOCK.map(row => `
            <tr class="${row.state === 'CORRUPT' ? 'row-error' : ''}">
                <td>${row.ts}</td>
                <td>${row.id}</td>
                <td>${row.prod}</td>
                <td>${row.amt}</td>
                <td><strong>${row.state}</strong></td>
            </tr>
        `).join('');
        document.getElementById("btn-run-silver").disabled = false;
    } else {
        bronzeTable.innerHTML = `<tr><td colspan="5" class="empty-row">No raw data in Bronze. Click "Ingest Raw Logs" to populate.</td></tr>`;
        document.getElementById("btn-run-silver").disabled = true;
    }
    
    // 2. Silver Table Render
    if (state.pipelineStep >= 2) {
        silverTable.innerHTML = SILVER_DATA_MOCK.map(row => {
            const isCorrected = row.prod === "Laptop Pro 15" && row.amt === "1125.00";
            return `
                <tr>
                    <td>${row.date}</td>
                    <td>${row.id}</td>
                    <td>${row.prod}</td>
                    <td class="${isCorrected ? 'cell-corrected' : ''}">${row.amt}</td>
                    <td><span style="color:#34a853; font-weight:bold;">${row.valid}</span></td>
                </tr>
            `;
        }).join('');
        document.getElementById("btn-run-gold").disabled = false;
    } else {
        silverTable.innerHTML = `<tr><td colspan="5" class="empty-row">Awaiting cleanup step (Run Silver ETL).</td></tr>`;
        document.getElementById("btn-run-gold").disabled = true;
    }
    
    // 3. Gold Table Render
    if (state.pipelineStep >= 3) {
        goldTable.innerHTML = GOLD_DATA_MOCK.map(row => `
            <tr>
                <td><strong>${row.prod}</strong></td>
                <td>${row.total}</td>
                <td>${row.txs}</td>
                <td>${row.avg}</td>
            </tr>
        `).join('');
    } else {
        goldTable.innerHTML = `<tr><td colspan="4" class="empty-row">Awaiting aggregations (Run Gold ETL).</td></tr>`;
    }
}

function generateBronzeData() {
    state.pipelineStep = 1;
    state.deltaVersion = 1;
    updateTimeTravelSlider(1);
    updateDeltaUI();
}

function runSilverETL() {
    state.pipelineStep = 2;
    state.deltaVersion = 2;
    updateTimeTravelSlider(2);
    
    // Highlight Silver row with animation
    const silverEl = document.querySelector(".stage-silver");
    silverEl.style.boxShadow = "0 0 15px var(--col-silver)";
    setTimeout(() => { silverEl.style.boxShadow = "none"; }, 1500);
    
    updateDeltaUI();
}

function runGoldETL() {
    state.pipelineStep = 3;
    state.deltaVersion = 2;
    updateTimeTravelSlider(2);
    
    // Highlight Gold row with animation
    const goldEl = document.querySelector(".stage-gold");
    goldEl.style.boxShadow = "0 0 15px var(--col-gold)";
    setTimeout(() => { goldEl.style.boxShadow = "none"; }, 1500);
    
    updateDeltaUI();
}

function updateTimeTravelSlider(val) {
    const slider = document.getElementById("time-travel-slider");
    const num = document.getElementById("current-version-num");
    if (slider) slider.value = val;
    if (num) num.innerText = `v${val}`;
    updateTransactionList(val);
}

function updateTransactionList(v) {
    const listEl = document.getElementById("delta-transaction-list");
    const history = DELTA_VERSIONS[v].txs;
    listEl.innerHTML = history.map(item => `<li>${item}</li>`).join('');
}

function changeDeltaVersion(versionVal) {
    const v = parseInt(versionVal);
    state.deltaVersion = v;
    document.getElementById("current-version-num").innerText = `v${v}`;
    updateTransactionList(v);
    
    const bronzeTable = document.getElementById("table-bronze-body");
    const silverTable = document.getElementById("table-silver-body");
    const goldTable = document.getElementById("table-gold-body");
    
    const vData = DELTA_VERSIONS[v];
    
    // Render Bronze
    if (vData.bronze.length > 0) {
        bronzeTable.innerHTML = vData.bronze.map(row => `
            <tr class="${row.state === 'CORRUPT' ? 'row-error' : ''}">
                <td>${row.ts}</td>
                <td>${row.id}</td>
                <td>${row.prod}</td>
                <td>${row.amt}</td>
                <td><strong>${row.state}</strong></td>
            </tr>
        `).join('');
    } else {
        bronzeTable.innerHTML = `<tr><td colspan="5" class="empty-row">Bronze table is empty in v0 snapshot.</td></tr>`;
    }
    
    // Render Silver
    if (vData.silver.length > 0) {
        silverTable.innerHTML = vData.silver.map(row => `
            <tr>
                <td>${row.date}</td>
                <td>${row.id}</td>
                <td>${row.prod}</td>
                <td>${row.amt}</td>
                <td><span style="color:#34a853; font-weight:bold;">${row.valid}</span></td>
            </tr>
        `).join('');
    } else {
        silverTable.innerHTML = `<tr><td colspan="5" class="empty-row">Silver table is empty or uninitialized in this version.</td></tr>`;
    }
    
    // Render Gold
    if (vData.gold.length > 0) {
        goldTable.innerHTML = vData.gold.map(row => `
            <tr>
                <td><strong>${row.prod}</strong></td>
                <td>${row.total}</td>
                <td>${row.txs}</td>
                <td>${row.avg}</td>
            </tr>
        `).join('');
    } else {
        goldTable.innerHTML = `<tr><td colspan="4" class="empty-row">Gold table is empty or uninitialized in this version.</td></tr>`;
    }
}

// ==========================================================================
// MODULE 3: UNITY CATALOG (GOVERNANCE & LINEAGE)
// ==========================================================================

function togglePrivilege(role, privilege) {
    state.unity[role][privilege] = !state.unity[role][privilege];
    
    // Update element class active status
    const btn = document.getElementById(`p${role.substring(0,2)}-${privilege}`);
    if (btn) {
        const isActive = state.unity[role][privilege];
        btn.classList.toggle("active", isActive);
        btn.innerText = `${privilege.toUpperCase()}: ${isActive ? 'ON' : 'OFF'}`;
    }
    
    // Update DDL Command Preview
    updateUnitySQLPreview(role);
    // Update PII dynamic masking simulation
    updatePIIMasking();
}

function updateUnitySQLPreview(activeRole) {
    const roleSQLNames = { engineer: 'Data_Engineer', analyst: 'BI_Analyst', scientist: 'Data_Scientist' };
    const privileges = state.unity[activeRole];
    
    let activePrivs = [];
    if (privileges.select) activePrivs.push("SELECT");
    if (privileges.modify) activePrivs.push("MODIFY");
    if (privileges.owner) activePrivs.push("OWNER");
    
    const previewEl = document.getElementById("unity-sql-preview");
    if (activePrivs.length > 0) {
        previewEl.innerText = `GRANT ${activePrivs.join(", ")} ON TABLE main.sales.silver_layer TO \`${roleSQLNames[activeRole]}\`;`;
    } else {
        previewEl.innerText = `REVOKE ALL PRIVILEGES ON TABLE main.sales.silver_layer FROM \`${roleSQLNames[activeRole]}\`;`;
    }
}

function updatePIIMasking() {
    const emailAnalyst = document.getElementById("masked-email");
    const emailEngineer = document.getElementById("unmasked-email");
    
    // If SELECT is revoked for analyst, deny reading the table entirely
    if (!state.unity.analyst.select) {
        emailAnalyst.innerText = "ACCESS DENIED (SELECT REVOKED)";
        emailAnalyst.style.color = "#ef4444";
    } else {
        emailAnalyst.innerText = "a****@company.com";
        emailAnalyst.style.color = "#ef4444";
    }
    
    // For engineer
    if (!state.unity.engineer.select) {
        emailEngineer.innerText = "ACCESS DENIED";
        emailEngineer.style.color = "#ef4444";
    } else {
        emailEngineer.innerText = "admin.jose@company.com";
        emailEngineer.style.color = "#34a853";
    }
}

const LINEAGE_NODES_INFO = {
    source: {
        title: "Raw files in Cloud (AWS S3 / Azure ADLS / GCP Storage)",
        text: "JSON and CSV event streams output by web servers. They contain semi-structured files saved directly to object stores. Unity Catalog tracks references to external storage locations to audit which compute clusters read files."
    },
    bronze: {
        title: "Delta Table 'bronze_layer'",
        text: "Loads files from raw storage directly without parsing values or dropping records. Unity Catalog records that this table depends on the storage path (Table-level lineage tracing)."
    },
    silver: {
        title: "Delta Table 'silver_layer'",
        text: "Removes bad format columns, formats timestamps to UTC, and filters invalid rows. Since it reads from the 'bronze_layer', Unity Catalog traces the dependency path. If validation fails downstream, you trace it back here."
    },
    gold: {
        title: "Delta Table 'gold_layer'",
        text: "Aggregated, metrics-heavy datasets tailored for specific line-of-business consumers. Reads from 'silver_layer'. This table is targeted by dashboards and machine learning pipelines."
    },
    bi: {
        title: "AI/BI Dashboards (BI Views)",
        text: "Business intelligence views reading from 'gold_layer'. Since Unity Catalog builds lineages automatically, compliance officers can verify exactly where dashboard metrics originate."
    },
    ml: {
        title: "MLflow / Machine Learning Models",
        text: "Predictive models reading feature sets from the Gold layer. Unity Catalog guarantees models inherit source table permissions. If a Data Scientist is barred from Gold, they cannot train models with the restricted features."
    }
};

function highlightLineage(nodeId) {
    state.lineageSelected = nodeId;
    
    // Reset all nodes
    document.querySelectorAll(".lineage-node").forEach(node => {
        node.classList.remove("active");
    });
    
    // Reset connection lines colors
    const lines = ["line-src-bronze", "line-bronze-silver", "line-silver-gold", "line-gold-bi", "line-gold-ml"];
    lines.forEach(lineId => {
        const line = document.getElementById(lineId);
        if (line) line.setAttribute("stroke", "#4a5568");
    });
    
    // Highlight selected node
    const nodeEl = document.getElementById(`node-${nodeId}`);
    if (nodeEl) nodeEl.classList.add("active");
    
    // Highlight connection paths leading/leaving the node
    if (nodeId === "source" || nodeId === "bronze" || nodeId === "silver" || nodeId === "gold" || nodeId === "bi" || nodeId === "ml") {
        let linesToColor = [];
        if (nodeId === "source") linesToColor = ["line-src-bronze"];
        if (nodeId === "bronze") linesToColor = ["line-src-bronze", "line-bronze-silver"];
        if (nodeId === "silver") linesToColor = ["line-src-bronze", "line-bronze-silver", "line-silver-gold"];
        if (nodeId === "gold") linesToColor = ["line-src-bronze", "line-bronze-silver", "line-silver-gold", "line-gold-bi", "line-gold-ml"];
        if (nodeId === "bi") linesToColor = ["line-src-bronze", "line-bronze-silver", "line-silver-gold", "line-gold-bi"];
        if (nodeId === "ml") linesToColor = ["line-src-bronze", "line-bronze-silver", "line-silver-gold", "line-gold-ml"];
        
        linesToColor.forEach(lineId => {
            const line = document.getElementById(lineId);
            if (line) line.setAttribute("stroke", "var(--acento-nube)");
        });
    }
    
    // Update Details Display Box
    const detailBox = document.getElementById("lineage-details-box");
    const info = LINEAGE_NODES_INFO[nodeId];
    if (info) {
        detailBox.innerHTML = `
            <strong>${info.title}:</strong>
            <p style="margin-top: 5px; color: var(--text-muted);">${info.text}</p>
        `;
    }
}

// ==========================================================================
// MODULE 4: GENIE AI CHAT & NOTEBOOK
// ==========================================================================

function runNotebookCell() {
    const outputEl = document.getElementById("notebook-output");
    const animBox = document.getElementById("spark-anim-box");
    const runBtn = document.getElementById("btn-run-nb");
    
    runBtn.disabled = true;
    outputEl.innerHTML = `
        <div class="output-header">Spark Console Job Running...</div>
        <div class="output-content" style="color:var(--acento-nube);">
            [INFO] Starting Spark Job on cluster (Driver: 10.0.0.1)...
            [INFO] Initializing Photon Execution Engine...
            [INFO] Analyzing physical execution plan (Catalyst Optimizer)...
            [INFO] Spawning tasks across worker nodes...
        </div>
    `;
    
    // Trigger Spark worker distribution animation
    animBox.style.borderColor = "var(--acento-nube)";
    document.querySelectorAll(".spark-node.worker").forEach(node => {
        node.classList.add("active-job");
    });
    document.getElementById("line-d-w1").classList.add("line-active");
    document.getElementById("line-d-w2").classList.add("line-active");
    document.getElementById("line-d-w3").classList.add("line-active");
    
    // Simulate query execution time (2 seconds)
    setTimeout(() => {
        runBtn.disabled = false;
        animBox.style.borderColor = "var(--border-color)";
        document.querySelectorAll(".spark-node.worker").forEach(node => {
            node.classList.remove("active-job");
        });
        document.getElementById("line-d-w1").classList.remove("line-active");
        document.getElementById("line-d-w2").classList.remove("line-active");
        document.getElementById("line-d-w3").classList.remove("line-active");
        
        // Show result table in the notebook output
        outputEl.innerHTML = `
            <div class="output-header">Execution Output (Query OK - Photon 1.8s):</div>
            <div class="output-content">
                <table class="table-custom" style="font-size:0.75rem;">
                    <thead>
                        <tr>
                            <th>Product</th>
                            <th>Total_Sales ($)</th>
                            <th>Total_Transactions</th>
                            <th>Average_Price ($)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><strong>Laptop Pro 15</strong></td>
                            <td>1125.00</td>
                            <td>1</td>
                            <td>1125.00</td>
                        </tr>
                        <tr>
                            <td><strong>RGB Mechanical Keyboard</strong></td>
                            <td>120.00</td>
                            <td>1</td>
                            <td>120.00</td>
                        </tr>
                        <tr>
                            <td><strong>Bluetooth Headphones</strong></td>
                            <td>89.90</td>
                            <td>1</td>
                            <td>89.90</td>
                        </tr>
                    </tbody>
                </table>
                <div style="color:#34a853; font-size:0.72rem; margin-top:8px; font-family:'Fira Code', monospace;">
                    ✓ Table main.sales.gold_layer created/updated successfully with 3 records.
                </div>
            </div>
        `;
        
        // Synchronously update the Delta UI table if the user hasn't run it yet
        state.pipelineStep = 3;
        updateDeltaUI();
        
    }, 2000);
}

function askAssistant() {
    const txtArea = document.getElementById("notebook-code-area");
    txtArea.value = `%python
# Databricks Assistant suggested this Spark DataFrame code:
from pyspark.sql.functions import col, sum, count, avg, round

# Load validated data from Silver
silver_df = spark.read.table("main.sales.silver_layer")

# Group and aggregate
gold_df = silver_df.groupBy("Product").agg(
    sum("Net_Amount").alias("Total_Sales"),
    count("*").alias("Total_Transactions"),
    round(avg("Net_Amount"), 2).alias("Average_Price")
)

# Overwrite Gold layer in Delta format
gold_df.write.format("delta").mode("overwrite").saveAsTable("main.sales.gold_layer")
print("Gold layer optimized using DataFrame API with Photon execution!")`;
}

// GENIE CHATBOT ENGINE (English)
const GENIE_CHAT_RESPONSES = {
    1: {
        text: "I've generated a query for the Gold layer grouped by product to calculate total sales. Here is the result:",
        sql: "SELECT Product, Total_Sales FROM main.sales.gold_layer ORDER BY Total_Sales DESC;",
        chart: `
            <div class="chat-chart-box">
                <span style="font-size:0.75rem; color:var(--text-muted);">Total Sales by Product (Gold Layer)</span>
                <svg viewBox="0 0 300 120" class="mini-svg-chart">
                    <!-- Laptop Bar -->
                    <rect x="10" y="20" width="160" height="20" fill="var(--db-orange)" rx="4"/>
                    <text x="180" y="34" fill="#fff" font-size="10">Laptop: $1,125</text>
                    <!-- Teclado Bar -->
                    <rect x="10" y="50" width="60" height="20" fill="var(--acento-nube)" rx="4"/>
                    <text x="80" y="64" fill="#fff" font-size="10">Keyboard: $120</text>
                    <!-- Auriculares Bar -->
                    <rect x="10" y="80" width="40" height="20" fill="#ffb703" rx="4"/>
                    <text x="60" y="94" fill="#fff" font-size="10">Headphones: $89.90</text>
                </svg>
            </div>
        `
    },
    2: {
        text: "Analyzing the Delta Lake transaction history: 5 raw records were processed from Bronze to Silver. 3 records were validated and stored, while 2 corrupt records (with null prices or negative amounts with empty product names) were filtered out to protect business metrics. Here is the SQL audit result:",
        sql: "SELECT count(*) FROM main.sales.bronze_layer WHERE status = 'CORRUPT';",
        chart: `
            <div class="chat-chart-box">
                <span style="font-size:0.75rem; color:var(--text-muted);">Data Quality Results (Data Quality Pipeline)</span>
                <svg viewBox="0 0 200 100" class="mini-svg-chart">
                    <circle cx="50" cy="50" r="30" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="12"/>
                    <circle cx="50" cy="50" r="30" fill="none" stroke="#34a853" stroke-width="12" stroke-dasharray="141 188" transform="rotate(-90 50 50)"/>
                    <circle cx="50" cy="50" r="30" fill="none" stroke="#ef4444" stroke-width="12" stroke-dasharray="47 188" transform="rotate(180 50 50)"/>
                    <text x="100" y="45" fill="#34a853" font-size="10" font-weight="bold">✓ 3 Valid (60%)</text>
                    <text x="100" y="65" fill="#ef4444" font-size="10" font-weight="bold">✗ 2 Corrupt (40%)</text>
                </svg>
            </div>
        `
    },
    3: {
        text: "Comparing total sales between Laptops and Headphones in the Gold layer. A significant difference is observed due to the unit price of each item.",
        sql: "SELECT Product, Total_Sales FROM main.sales.gold_layer WHERE Product IN ('Laptop Pro 15', 'Bluetooth Headphones');",
        chart: `
            <div class="chat-chart-box">
                <span style="font-size:0.75rem; color:var(--text-muted);">Revenue Comparison</span>
                <svg viewBox="0 0 300 100" class="mini-svg-chart">
                    <rect x="20" y="10" width="12" height="70" fill="var(--db-orange)"/>
                    <text x="20" y="92" fill="#fff" font-size="8">Laptops</text>
                    <rect x="80" y="65" width="12" height="15" fill="#ffb703"/>
                    <text x="80" y="92" fill="#fff" font-size="8">Headphones</text>
                    <line x1="10" y1="80" x2="150" y2="80" stroke="#4a5568" stroke-width="2"/>
                    <text x="110" y="30" fill="#fff" font-size="10">Difference: 12.5x</text>
                </svg>
            </div>
        `
    }
};

function appendGenieMessage(sender, text, htmlContent = "") {
    const history = document.getElementById("genie-chat-history");
    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${sender}`;
    bubble.innerHTML = text;
    
    if (htmlContent) {
        bubble.innerHTML += htmlContent;
    }
    
    history.appendChild(bubble);
    history.scrollTop = history.scrollHeight;
}

function sendGeniePreset(id) {
    const queryTitles = {
        1: "What are the total sales by product in Gold?",
        2: "Which records were rejected or corrected in Silver?",
        3: "Compare Laptop vs Headphone sales"
    };
    
    // Append user query
    appendGenieMessage('user', queryTitles[id]);
    
    // Simulate Genie typing delay
    appendGenieMessage('assistant', "🧠 Analyzing natural language question and compiling to Spark SQL...");
    const loadingBubble = document.querySelector("#genie-chat-history .chat-bubble.assistant:last-child");
    
    setTimeout(() => {
        const response = GENIE_CHAT_RESPONSES[id];
        loadingBubble.innerHTML = `
            ${response.text}
            <div class="chat-sql"><strong>Generated SQL:</strong><br>${response.sql}</div>
            ${response.chart}
        `;
        document.getElementById("genie-chat-history").scrollTop = document.getElementById("genie-chat-history").scrollHeight;
    }, 1200);
}

function sendGenieCustomMessage() {
    const inputEl = document.getElementById("genie-text-input");
    const queryText = inputEl.value.trim();
    if (!queryText) return;
    
    inputEl.value = "";
    appendGenieMessage('user', queryText);
    
    appendGenieMessage('assistant', "🧠 Inspecting schema metadata in Unity Catalog...");
    const loadingBubble = document.querySelector("#genie-chat-history .chat-bubble.assistant:last-child");
    
    const queryLower = queryText.toLowerCase();
    
    setTimeout(() => {
        let answerText = "";
        let sql = "";
        let chart = "";
        
        if (queryLower.includes("gold") || queryLower.includes("sales") || queryLower.includes("product")) {
            answerText = "I found aggregated sales records in `main.sales.gold_layer`. Total sales volume is $1,334.90 across 3 distinct product lines.";
            sql = "SELECT Product, Total_Sales FROM main.sales.gold_layer;";
            chart = `
                <div class="chat-chart-box">
                    <svg viewBox="0 0 300 80" class="mini-svg-chart">
                        <rect x="10" y="10" width="150" height="15" fill="var(--db-orange)"/>
                        <text x="170" y="22" fill="#fff" font-size="9">Laptops ($1125)</text>
                        <rect x="10" y="35" width="40" height="15" fill="var(--acento-nube)"/>
                        <text x="60" y="47" fill="#fff" font-size="9">Others ($209.90)</text>
                    </svg>
                </div>
            `;
        } else if (queryLower.includes("silver") || queryLower.includes("error") || queryLower.includes("clean")) {
            answerText = "Raw JSON event logs were parsed in the Silver layer. I found that 2 malformed rows were quarantined and filtered out.";
            sql = "SELECT * FROM main.sales.silver_layer WHERE Validated_Cash = 'YES';";
        } else if (queryLower.includes("dbu") || queryLower.includes("cost") || queryLower.includes("price")) {
            answerText = "Computation billing is processed via Databricks Units (DBU). You can configure clusters and run active pricing models inside the 'DBU Calculator' tab.";
            sql = "-- Interactive DBU Pricing Simulation --";
        } else {
            answerText = `I couldn't map "${queryText}" to a specific table in the schema. Try asking: "What are the total sales by product in Gold?" or searching the sales catalog.`;
            sql = "-- Suggested query template --\nSELECT * FROM main.sales.gold_layer LIMIT 10;";
        }
        
        loadingBubble.innerHTML = `
            ${answerText}
            <div class="chat-sql"><strong>Generated SQL:</strong><br>${sql}</div>
            ${chart}
        `;
        document.getElementById("genie-chat-history").scrollTop = document.getElementById("genie-chat-history").scrollHeight;
    }, 1500);
}

// ==========================================================================
// MODULE 5: DBU COST CALCULATOR
// ==========================================================================

function toggleServerlessOptions() {
    const workloadSelect = document.getElementById("dbu-workload-select");
    const serverlessChk = document.getElementById("dbu-serverless-chk");
    
    if (workloadSelect.value === 'sqlserverless') {
        serverlessChk.checked = true;
        serverlessChk.disabled = true; // Hardcoded true for Serverless SQL
    } else {
        serverlessChk.disabled = false;
    }
}

let instanceMultiplier = 0.75; // Small standard node default

function setInstanceSize(size, element) {
    // Toggle active class on UI radio cards
    document.querySelectorAll(".radio-card").forEach(el => el.classList.remove("active"));
    element.classList.add("active");
    
    // Select internal hidden radio
    element.querySelector("input").checked = true;
    
    // Set multiplier
    if (size === 'small') instanceMultiplier = 0.75;
    if (size === 'medium') instanceMultiplier = 1.50;
    if (size === 'large') instanceMultiplier = 3.00;
    
    calculateDBUs();
}

function calculateDBUs() {
    const workload = document.getElementById("dbu-workload-select").value;
    const isServerless = document.getElementById("dbu-serverless-chk").checked;
    const workers = parseInt(document.getElementById("dbu-workers-slider").value);
    const hours = parseInt(document.getElementById("dbu-hours-slider").value);
    
    // DBU weights based on official general ratios
    let workloadFactor = 1.0; 
    if (workload === 'jobs') workloadFactor = 0.15; // Jobs compute license is much cheaper
    if (workload === 'allpurpose') workloadFactor = 0.40;
    if (workload === 'sqlserverless') workloadFactor = 0.55;
    
    // DBUs per Hour: Nodes (Workers + 1 Driver Node) * Instance DBU rate * workload complexity factor
    const totalNodes = workload === 'sqlserverless' ? workers : (workers + 1); // Serverless abstracts driver cost
    const dbusPerHour = totalNodes * instanceMultiplier * workloadFactor * 4; // normalized scaling
    const monthlyDBUs = dbusPerHour * hours;
    
    // Costs in USD
    let dbuRate = 0.30; // Azure default DBU price
    let cloudComputeRate = 0.18; // Virtual VM compute cost
    
    if (state.activeCloud === 'aws') {
        dbuRate = 0.37;
        cloudComputeRate = 0.15;
    } else if (state.activeCloud === 'gcp') {
        dbuRate = 0.26;
        cloudComputeRate = 0.16;
    }
    
    let databricksLicenceCost = monthlyDBUs * dbuRate;
    let cloudInfrastructureCost = monthlyDBUs * cloudComputeRate;
    
    if (isServerless) {
        databricksLicenceCost = monthlyDBUs * (dbuRate + cloudComputeRate * 0.95);
        cloudInfrastructureCost = 0; // Merged
    }
    
    const totalCost = databricksLicenceCost + cloudInfrastructureCost;
    
    // Render outputs in the DOM
    document.getElementById("res-dbu-per-hour").innerText = dbusPerHour.toFixed(2);
    document.getElementById("res-dbu-per-month").innerText = Math.round(monthlyDBUs).toLocaleString();
    
    document.getElementById("bill-databricks-cost").innerText = `$${databricksLicenceCost.toFixed(2)} USD`;
    document.getElementById("bill-cloud-cost").innerText = isServerless ? "Free (Included in Serverless)" : `$${cloudInfrastructureCost.toFixed(2)} USD`;
    document.getElementById("bill-total-cost").innerText = `$${totalCost.toFixed(2)} USD`;
}

// ==========================================================================
// MODULE 6: COMMUNITY SANDBOX RETOS
// ==========================================================================

function appendConsoleLog(text) {
    const consoleLog = document.getElementById("sb-console-log");
    consoleLog.innerText += `\n${text}`;
    consoleLog.scrollTop = consoleLog.scrollHeight;
}

function runSandboxStep(stepNum) {
    const progressWrap = document.getElementById("sb-progress-bar-wrap");
    const progressFill = document.getElementById("sb-progress-bar-fill");
    
    progressWrap.style.display = "block";
    progressFill.style.width = "0%";
    
    if (stepNum === 1) {
        const btn = document.getElementById("btn-sb-1");
        btn.disabled = true;
        appendConsoleLog("[INFO] Requesting a free Single-Node cluster from Community Edition...");
        
        let width = 0;
        const interval = setInterval(() => {
            width += 10;
            progressFill.style.width = `${width}%`;
            if (width >= 100) {
                clearInterval(interval);
                state.sandbox.clusterRunning = true;
                
                // Update Step Card UI
                const stepCard1 = document.getElementById("sc-step-1");
                stepCard1.classList.remove("active");
                stepCard1.classList.add("completed");
                
                const stepCard2 = document.getElementById("sc-step-2");
                stepCard2.classList.remove("disabled");
                stepCard2.classList.add("active");
                
                document.getElementById("btn-sb-2").disabled = false;
                appendConsoleLog("[OK] Virtual clúster 'Community-Node-Free' provisioned (15GB RAM, 1 vCPU).");
                progressWrap.style.display = "none";
            }
        }, 150);
    }
    
    if (stepNum === 2) {
        const btn = document.getElementById("btn-sb-2");
        btn.disabled = true;
        appendConsoleLog("[INFO] Attaching workbook notebook 'my_first_spark_notebook' to node context...");
        
        let width = 0;
        const interval = setInterval(() => {
            width += 20;
            progressFill.style.width = `${width}%`;
            if (width >= 100) {
                clearInterval(interval);
                state.sandbox.notebookAttached = true;
                
                const stepCard2 = document.getElementById("sc-step-2");
                stepCard2.classList.remove("active");
                stepCard2.classList.add("completed");
                
                const stepCard3 = document.getElementById("sc-step-3");
                stepCard3.classList.remove("disabled");
                stepCard3.classList.add("active");
                
                document.getElementById("btn-sb-3").disabled = false;
                appendConsoleLog("[OK] Notebook attached. Local SparkSession ('spark') initialized.");
                progressWrap.style.display = "none";
            }
        }, 120);
    }
    
    if (stepNum === 3) {
        const btn = document.getElementById("btn-sb-3");
        btn.disabled = true;
        appendConsoleLog("[INFO] Executing sample Spark SQL count query...");

        
        let width = 0;
        const interval = setInterval(() => {
            width += 25;
            progressFill.style.width = `${width}%`;
            if (width >= 100) {
                clearInterval(interval);
                state.sandbox.completed = true;
                
                const stepCard3 = document.getElementById("sc-step-3");
                stepCard3.classList.remove("active");
                stepCard3.classList.add("completed");
                
                appendConsoleLog("[OK] Spark Job completed in 0.45s.");
                appendConsoleLog("-------------------------------------------");
                appendConsoleLog("Output: count(*) = 10,000 logs processed.");
                appendConsoleLog("Congratulations! You have completed the learning sandbox.");
                progressWrap.style.display = "none";
            }
        }, 200);
    }
}

// ==========================================================================
// MODULE 7: ENTERPRISE STRATEGY
// ==========================================================================

// KPI Counter Animation
function animateKPI(elementId, targetValue, suffix) {
    const el = document.getElementById(elementId);
    if (!el) return;
    let current = 0;
    const step = Math.ceil(targetValue / 40);
    const timer = setInterval(() => {
        current = Math.min(current + step, targetValue);
        const inner = suffix ? `${current}<span>${suffix}</span>` : `${current}`;
        el.innerHTML = inner;
        if (current >= targetValue) clearInterval(timer);
    }, 30);
}

function startEnterpriseKPIs() {
    animateKPI('kpi-silos', 12, null);
    animateKPI('kpi-faster', 10, 'x');
    animateKPI('kpi-cost', 45, '%');
    animateKPI('kpi-clouds', 3, null);
}

// Expandable Benefit Cards
function toggleBenefitCard(cardNum) {
    const body = document.getElementById(`bcard-body-${cardNum}`);
    const icon = document.getElementById(`bcard-icon-${cardNum}`);
    
    if (!body || !icon) return;
    
    const isOpen = body.classList.contains('open');
    
    // Close all others
    for (let i = 1; i <= 5; i++) {
        const b = document.getElementById(`bcard-body-${i}`);
        const ic = document.getElementById(`bcard-icon-${i}`);
        if (b) b.classList.remove('open');
        if (ic) ic.classList.remove('open');
    }
    
    // Toggle clicked
    if (!isOpen) {
        body.classList.add('open');
        icon.classList.add('open');
    }
}

// Quiz Logic
const quizAnswers = {};

function answerQuiz(questionNum, answer, btn) {
    // Lock question
    const qEl = document.getElementById(`quiz-q${questionNum}`);
    const opts = qEl.querySelectorAll('.quiz-opt');
    opts.forEach(o => {
        o.disabled = true;
        o.classList.remove('selected-yes', 'selected-no');
    });
    btn.classList.add(answer === 'yes' ? 'selected-yes' : 'selected-no');
    
    quizAnswers[questionNum] = answer;
    
    // Check if all 4 answered
    if (Object.keys(quizAnswers).length === 4) {
        showQuizResult();
    }
}

function showQuizResult() {
    const yesCount = Object.values(quizAnswers).filter(a => a === 'yes').length;
    const resultEl = document.getElementById('quiz-result');
    const scoreEl = document.getElementById('quiz-score-text');
    const recEl = document.getElementById('quiz-recommendation');
    
    resultEl.style.display = 'block';
    
    let scoreLabel = '';
    let recText = '';
    
    if (yesCount === 4) {
        scoreLabel = '🏆 Score: 4/4 — Excellent Strategic Fit';
        scoreEl.style.color = '#34a853';
        recText = 'Your organization presents all the classic pain points that Databricks solves. You have siloed data infrastructure, self-service BI bottlenecks, cloud flexibility concerns, and active AI ambitions. <strong>Databricks Lakehouse is a strong strategic fit</strong> and should be evaluated for a full enterprise procurement process including a POC (Proof of Concept) engagement.';
    } else if (yesCount >= 2) {
        scoreLabel = `✅ Score: ${yesCount}/4 — Good Strategic Alignment`;
        scoreEl.style.color = 'var(--acento-nube)';
        recText = `Your organization aligns with ${yesCount} of the 4 key Databricks strategic value drivers. <strong>A targeted pilot deployment</strong> is recommended to quantify ROI in specific areas before committing to a full enterprise rollout. Focus on the use cases where you answered "Yes" to maximize immediate impact.`;
    } else {
        scoreLabel = `ℹ️ Score: ${yesCount}/4 — Limited Immediate Need`;
        scoreEl.style.color = 'var(--text-muted)';
        recText = 'Your organization may not face the immediate pain points Databricks is designed to solve. Consider reviewing this assessment in 12-18 months as your data strategy matures, or explore specific Databricks capabilities like <strong>Serverless SQL or Genie AI</strong> as standalone value-add pilots without a full platform migration.';
    }
    
    scoreEl.textContent = scoreLabel;
    recEl.innerHTML = recText;
    resultEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Hook KPI animation to tab activation
document.addEventListener('DOMContentLoaded', () => {
    const enterpriseTab = document.getElementById('nav-enterprise');
    if (enterpriseTab) {
        enterpriseTab.addEventListener('click', () => {
            setTimeout(startEnterpriseKPIs, 400);
        });
    }
});

